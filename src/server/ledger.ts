import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  accounts,
  categories,
  plannedPayments,
  recurringTransactions,
  savingsContributions,
  savingsGoals,
  transactionLabels,
  transactions,
  transfers,
  userPreferences,
} from '../db/schema.ts';
import { convertCurrency, createDedupNotification, evaluateUserAlerts, getCurrencyRateMap } from './finance.ts';
import { fromCents, toCents, todayIsoDate, toNumber } from './security.ts';

function advanceRecurringDate(currentDateStr: string, frequency: string, fixedDay?: number | null): string {
  const d = new Date(`${currentDateStr}T00:00:00Z`);
  if (frequency === 'daily') {
    d.setUTCDate(d.getUTCDate() + 1);
  } else if (frequency === 'weekly') {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    const nextMonth = d.getUTCMonth() + 1;
    d.setUTCMonth(nextMonth);
    if (fixedDay && fixedDay >= 1 && fixedDay <= 28) {
      d.setUTCDate(fixedDay);
    }
  } else if (frequency === 'yearly') {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  }
  return d.toISOString().slice(0, 10);
}

export async function processDueRecurringForUser(userId: number): Promise<number> {
  const today = todayIsoDate();
  const due = await db
    .select()
    .from(recurringTransactions)
    .where(
      and(
        eq(recurringTransactions.userId, userId),
        eq(recurringTransactions.isActive, true),
        lte(recurringTransactions.nextRunDate, today),
      ),
    )
    .orderBy(asc(recurringTransactions.nextRunDate));

  if (due.length === 0) return 0;
  const rates = await getCurrencyRateMap();
  const prefsRows = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  const notifyRecurring = prefsRows[0]?.notifyRecurring ?? true;

  let processedCount = 0;

  for (const rule of due) {
    let cursorDate = rule.nextRunDate;
    let safety = 0;
    while (cursorDate <= today && safety < 12) {
      safety++;
      const runDate = cursorDate;
      const nextDate = advanceRecurringDate(runDate, rule.frequency, rule.fixedDay);

      await db.transaction(async (tx) => {
        const [acc] = await tx
          .select()
          .from(accounts)
          .where(and(eq(accounts.id, rule.accountId), eq(accounts.userId, userId)));
        if (!acc) return;

        const amountInAcc = convertCurrency(toNumber(rule.amount), rule.currency, acc.currency, rates);
        const signedCents =
          rule.type === 'income' ? toCents(amountInAcc) : -toCents(amountInAcc);

        // Atomic advance check to prevent concurrent double-run
        const updatedRule = await tx
          .update(recurringTransactions)
          .set({ nextRunDate: nextDate })
          .where(
            and(
              eq(recurringTransactions.id, rule.id),
              eq(recurringTransactions.nextRunDate, runDate),
            ),
          )
          .returning();
        if (updatedRule.length === 0) return;

        await tx.insert(transactions).values({
          userId,
          accountId: acc.id,
          type: rule.type,
          name: rule.name,
          categoryId: rule.categoryId,
          categoryName: rule.categoryName,
          amount: fromCents(toCents(rule.amount)),
          signedDelta: fromCents(signedCents),
          currency: rule.currency,
          paymentMethod: rule.paymentMethod,
          counterparty: rule.counterparty,
          date: runDate,
          notes: rule.notes ? `${rule.notes} (Recurring)` : 'Recurring schedule',
          color: rule.color,
          isRecurring: true,
          recurringId: rule.id,
        });

        await tx
          .update(accounts)
          .set({
            currentBalance: sql`${accounts.currentBalance} + ${fromCents(signedCents)}::numeric`,
            updatedAt: new Date(),
          })
          .where(eq(accounts.id, acc.id));

        processedCount++;
      });

      if (notifyRecurring) {
        const sym = rates[rule.currency]?.symbol ?? rule.currency;
        await createDedupNotification({
          userId,
          type: 'recurring_due',
          title: `Recurring ${rule.type} recorded: ${rule.name}`,
          message: `${rule.name} (${sym}${toNumber(rule.amount).toFixed(2)}) was automatically posted on ${runDate}.`,
          severity: rule.type === 'income' ? 'success' : 'info',
          entityType: 'recurring',
          entityId: rule.id,
          dedupKey: `recurring:${rule.id}:${runDate}`,
        });
      }

      cursorDate = nextDate;
    }
  }

  if (processedCount > 0) {
    await evaluateUserAlerts(userId);
  }
  return processedCount;
}

export async function createLedgerTransaction(params: {
  userId: number;
  accountId: number;
  type: 'income' | 'expense';
  name: string;
  categoryId?: number | null;
  categoryName?: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  counterparty: string;
  date: string;
  notes: string;
  color: string;
  labelIds?: number[];
  isRecurring?: boolean;
  frequency?: string;
  fixedDay?: number | null;
}) {
  if (params.amount <= 0) {
    throw new Error('Amount must be greater than zero.');
  }

  const rates = await getCurrencyRateMap();

  const created = await db.transaction(async (tx) => {
    const [acc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.accountId), eq(accounts.userId, params.userId)));

    if (!acc) {
      throw new Error('Selected account not found.');
    }

    let resolvedCategoryName = params.categoryName || 'General';
    let resolvedCategoryId: number | null = params.categoryId ?? null;
    if (resolvedCategoryId) {
      const [cat] = await tx
        .select()
        .from(categories)
        .where(and(eq(categories.id, resolvedCategoryId), eq(categories.userId, params.userId)));
      if (cat) {
        resolvedCategoryName = cat.name;
      } else {
        resolvedCategoryId = null;
      }
    }

    const amountInAcc = convertCurrency(params.amount, params.currency, acc.currency, rates);
    const deltaCents = params.type === 'income' ? toCents(amountInAcc) : -toCents(amountInAcc);

    let recurringId: number | null = null;
    if (params.isRecurring && params.frequency) {
      const nextRunDate = advanceRecurringDate(params.date, params.frequency, params.fixedDay);
      const [rec] = await tx
        .insert(recurringTransactions)
        .values({
          userId: params.userId,
          type: params.type,
          name: params.name,
          amount: fromCents(toCents(params.amount)),
          currency: params.currency,
          accountId: acc.id,
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          paymentMethod: params.paymentMethod,
          counterparty: params.counterparty,
          frequency: params.frequency,
          fixedDay: params.fixedDay ?? null,
          nextRunDate,
          notes: params.notes,
          color: params.color,
        })
        .returning();
      recurringId = rec.id;
    }

    const [inserted] = await tx
      .insert(transactions)
      .values({
        userId: params.userId,
        accountId: acc.id,
        type: params.type,
        name: params.name,
        categoryId: resolvedCategoryId,
        categoryName: resolvedCategoryName,
        amount: fromCents(toCents(params.amount)),
        signedDelta: fromCents(deltaCents),
        currency: params.currency,
        paymentMethod: params.paymentMethod,
        counterparty: params.counterparty,
        date: params.date,
        notes: params.notes,
        color: params.color,
        isRecurring: Boolean(params.isRecurring),
        recurringId,
      })
      .returning();

    if (params.labelIds && params.labelIds.length > 0) {
      await tx
        .insert(transactionLabels)
        .values(
          params.labelIds.map((labelId) => ({
            transactionId: inserted.id,
            labelId,
          })),
        )
        .onConflictDoNothing();
    }

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${fromCents(deltaCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, acc.id));

    return inserted;
  });

  await evaluateUserAlerts(params.userId);
  return created;
}

export async function updateLedgerTransaction(params: {
  userId: number;
  transactionId: number;
  accountId: number;
  name: string;
  categoryId?: number | null;
  categoryName?: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  counterparty: string;
  date: string;
  notes: string;
  color: string;
  labelIds?: number[];
}) {
  if (params.amount <= 0) {
    throw new Error('Amount must be greater than zero.');
  }
  const rates = await getCurrencyRateMap();

  const updated = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, params.transactionId), eq(transactions.userId, params.userId)));

    if (!existing) {
      throw new Error('Transaction not found.');
    }
    if (existing.type !== 'income' && existing.type !== 'expense') {
      throw new Error('Only income or expense records can be edited here.');
    }

    const [targetAcc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.accountId), eq(accounts.userId, params.userId)));
    if (!targetAcc) {
      throw new Error('Target account not found.');
    }

    // Reverse old delta on old account
    const oldDeltaCents = toCents(existing.signedDelta);
    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} - ${fromCents(oldDeltaCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, existing.accountId));

    let resolvedCategoryName = params.categoryName || existing.categoryName;
    let resolvedCategoryId: number | null = params.categoryId ?? null;
    if (resolvedCategoryId) {
      const [cat] = await tx
        .select()
        .from(categories)
        .where(and(eq(categories.id, resolvedCategoryId), eq(categories.userId, params.userId)));
      if (cat) {
        resolvedCategoryName = cat.name;
      } else {
        resolvedCategoryId = null;
      }
    }

    const amountInTarget = convertCurrency(params.amount, params.currency, targetAcc.currency, rates);
    const newDeltaCents = existing.type === 'income' ? toCents(amountInTarget) : -toCents(amountInTarget);

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${fromCents(newDeltaCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, targetAcc.id));

    const [row] = await tx
      .update(transactions)
      .set({
        accountId: targetAcc.id,
        name: params.name,
        categoryId: resolvedCategoryId,
        categoryName: resolvedCategoryName,
        amount: fromCents(toCents(params.amount)),
        signedDelta: fromCents(newDeltaCents),
        currency: params.currency,
        paymentMethod: params.paymentMethod,
        counterparty: params.counterparty,
        date: params.date,
        notes: params.notes,
        color: params.color,
        updatedAt: new Date(),
      })
      .where(eq(transactions.id, existing.id))
      .returning();

    if (params.labelIds !== undefined) {
      await tx.delete(transactionLabels).where(eq(transactionLabels.transactionId, existing.id));
      if (params.labelIds.length > 0) {
        await tx
          .insert(transactionLabels)
          .values(params.labelIds.map((labelId) => ({ transactionId: existing.id, labelId })))
          .onConflictDoNothing();
      }
    }

    return row;
  });

  await evaluateUserAlerts(params.userId);
  return updated;
}

export async function deleteLedgerTransaction(userId: number, transactionId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)));

    if (!existing) {
      throw new Error('Transaction not found.');
    }
    if (existing.type === 'transfer_in' || existing.type === 'transfer_out') {
      throw new Error('Delete transfers from the Transfers section to keep both accounts balanced.');
    }
    if (existing.type === 'savings_contribution') {
      throw new Error('Manage savings contributions from the Savings Goals section.');
    }

    const deltaCents = toCents(existing.signedDelta);
    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} - ${fromCents(deltaCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, existing.accountId));

    await tx.delete(transactions).where(eq(transactions.id, existing.id));
  });

  await evaluateUserAlerts(userId);
}

export async function createBalanceAdjustment(params: {
  userId: number;
  accountId: number;
  newBalance: number;
  reason: string;
}) {
  const result = await db.transaction(async (tx) => {
    const [acc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.accountId), eq(accounts.userId, params.userId)));

    if (!acc) {
      throw new Error('Account not found.');
    }

    const currentCents = toCents(acc.currentBalance);
    const targetCents = toCents(params.newBalance);
    const deltaCents = targetCents - currentCents;
    if (deltaCents === 0) {
      throw new Error('New balance matches current balance; no adjustment needed.');
    }

    const [entry] = await tx
      .insert(transactions)
      .values({
        userId: params.userId,
        accountId: acc.id,
        type: 'adjustment',
        name: 'Transparent Balance Adjustment',
        categoryName: 'Balance Adjustment',
        amount: fromCents(Math.abs(deltaCents)),
        signedDelta: fromCents(deltaCents),
        currency: acc.currency,
        paymentMethod: 'Ledger Reconciliation',
        counterparty: 'Self Adjustment',
        date: todayIsoDate(),
        notes: params.reason || 'Manual reconciliation adjustment',
        color: '#475569',
      })
      .returning();

    const [updatedAccount] = await tx
      .update(accounts)
      .set({
        currentBalance: fromCents(targetCents),
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, acc.id))
      .returning();

    return { adjustment: entry, account: updatedAccount };
  });

  await evaluateUserAlerts(params.userId);
  return result;
}

export async function executeAtomicTransfer(params: {
  userId: number;
  fromAccountId: number;
  toAccountId: number;
  amount: number;
  date: string;
  notes: string;
}) {
  if (params.fromAccountId === params.toAccountId) {
    throw new Error('Source and destination accounts must be different.');
  }
  if (params.amount <= 0) {
    throw new Error('Transfer amount must be greater than zero.');
  }

  const rates = await getCurrencyRateMap();

  const created = await db.transaction(async (tx) => {
    const [fromAcc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.fromAccountId), eq(accounts.userId, params.userId)));
    const [toAcc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.toAccountId), eq(accounts.userId, params.userId)));

    if (!fromAcc || !toAcc) {
      throw new Error('Both source and destination accounts must exist.');
    }

    const outCents = toCents(params.amount);
    const convertedAmount = convertCurrency(params.amount, fromAcc.currency, toAcc.currency, rates);
    const inCents = toCents(convertedAmount);

    const [transfer] = await tx
      .insert(transfers)
      .values({
        userId: params.userId,
        fromAccountId: fromAcc.id,
        toAccountId: toAcc.id,
        amount: fromCents(outCents),
        convertedAmount: fromCents(inCents),
        date: params.date,
        notes: params.notes,
      })
      .returning();

    await tx.insert(transactions).values([
      {
        userId: params.userId,
        accountId: fromAcc.id,
        type: 'transfer_out',
        name: `Transfer to ${toAcc.name}`,
        categoryName: 'Transfer',
        amount: fromCents(outCents),
        signedDelta: fromCents(-outCents),
        currency: fromAcc.currency,
        paymentMethod: 'Internal Transfer',
        counterparty: toAcc.name,
        date: params.date,
        notes: params.notes,
        color: '#334155',
        transferId: transfer.id,
      },
      {
        userId: params.userId,
        accountId: toAcc.id,
        type: 'transfer_in',
        name: `Transfer from ${fromAcc.name}`,
        categoryName: 'Transfer',
        amount: fromCents(inCents),
        signedDelta: fromCents(inCents),
        currency: toAcc.currency,
        paymentMethod: 'Internal Transfer',
        counterparty: fromAcc.name,
        date: params.date,
        notes: params.notes,
        color: '#334155',
        transferId: transfer.id,
      },
    ]);

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} - ${fromCents(outCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, fromAcc.id));

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${fromCents(inCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, toAcc.id));

    return transfer;
  });

  await evaluateUserAlerts(params.userId);
  return created;
}

export async function deleteAtomicTransfer(userId: number, transferId: number): Promise<void> {
  await db.transaction(async (tx) => {
    const [tr] = await tx
      .select()
      .from(transfers)
      .where(and(eq(transfers.id, transferId), eq(transfers.userId, userId)));
    if (!tr) {
      throw new Error('Transfer not found.');
    }

    const outCents = toCents(tr.amount);
    const inCents = toCents(tr.convertedAmount);

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${fromCents(outCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, tr.fromAccountId));

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} - ${fromCents(inCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, tr.toAccountId));

    // Transactions cascade on delete of transfer
    await tx.delete(transfers).where(eq(transfers.id, tr.id));
  });

  await evaluateUserAlerts(userId);
}

export async function payPlannedPaymentAtomically(userId: number, paymentId: number) {
  const rates = await getCurrencyRateMap();

  const result = await db.transaction(async (tx) => {
    // Atomic claim: only transition pending -> paid once!
    const claimed = await tx
      .update(plannedPayments)
      .set({
        status: 'paid',
        paidAt: new Date(),
      })
      .where(
        and(
          eq(plannedPayments.id, paymentId),
          eq(plannedPayments.userId, userId),
          eq(plannedPayments.status, 'pending'),
        ),
      )
      .returning();

    if (claimed.length === 0) {
      throw new Error('Planned payment not found or already processed.');
    }

    const payment = claimed[0];
    if (payment.expenseTransactionId) {
      throw new Error('Planned payment has already generated an expense record.');
    }

    const [acc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, payment.accountId), eq(accounts.userId, userId)));
    if (!acc) {
      throw new Error('Payment source account not found.');
    }

    const amountInAcc = convertCurrency(toNumber(payment.amount), payment.currency, acc.currency, rates);
    const deltaCents = -toCents(amountInAcc);

    const [expenseTx] = await tx
      .insert(transactions)
      .values({
        userId,
        accountId: acc.id,
        type: 'expense',
        name: payment.name,
        categoryId: payment.categoryId,
        categoryName: payment.categoryName,
        amount: fromCents(toCents(payment.amount)),
        signedDelta: fromCents(deltaCents),
        currency: payment.currency,
        paymentMethod: acc.type === 'wallet' ? 'Cash' : 'Bank Transfer',
        counterparty: payment.name,
        date: todayIsoDate(),
        notes: payment.notes ? `${payment.notes} (Planned payment settled)` : 'Planned payment settled',
        color: '#0F172A',
        plannedPaymentId: payment.id,
      })
      .returning();

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} + ${fromCents(deltaCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, acc.id));

    const [finalPayment] = await tx
      .update(plannedPayments)
      .set({ expenseTransactionId: expenseTx.id })
      .where(eq(plannedPayments.id, payment.id))
      .returning();

    return { payment: finalPayment, transaction: expenseTx };
  });

  await evaluateUserAlerts(userId);
  return result;
}

export async function contributeToSavingsGoal(params: {
  userId: number;
  goalId: number;
  accountId: number;
  amount: number;
  date: string;
  notes: string;
}) {
  if (params.amount <= 0) {
    throw new Error('Contribution amount must be greater than zero.');
  }
  const rates = await getCurrencyRateMap();

  const result = await db.transaction(async (tx) => {
    const [goal] = await tx
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, params.goalId), eq(savingsGoals.userId, params.userId)));
    const [acc] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, params.accountId), eq(accounts.userId, params.userId)));

    if (!goal || !acc) {
      throw new Error('Goal or funding account not found.');
    }

    const outCents = toCents(params.amount);
    const convertedToGoal = convertCurrency(params.amount, acc.currency, goal.currency, rates);
    const addGoalCents = toCents(convertedToGoal);

    const [contribution] = await tx
      .insert(savingsContributions)
      .values({
        userId: params.userId,
        goalId: goal.id,
        accountId: acc.id,
        amount: fromCents(outCents),
        convertedAmount: fromCents(addGoalCents),
        date: params.date,
        notes: params.notes,
      })
      .returning();

    await tx.insert(transactions).values({
      userId: params.userId,
      accountId: acc.id,
      type: 'savings_contribution',
      name: `Savings: ${goal.name}`,
      categoryName: 'Savings Contribution',
      amount: fromCents(outCents),
      signedDelta: fromCents(-outCents),
      currency: acc.currency,
      paymentMethod: 'Goal Allocation',
      counterparty: goal.name,
      date: params.date,
      notes: params.notes,
      color: goal.color,
      savingsContributionId: contribution.id,
    });

    await tx
      .update(accounts)
      .set({
        currentBalance: sql`${accounts.currentBalance} - ${fromCents(outCents)}::numeric`,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, acc.id));

    const prevGoalCents = toCents(goal.currentAmount);
    const newGoalCents = prevGoalCents + addGoalCents;
    const targetCents = toCents(goal.targetAmount);
    const isCompleted = newGoalCents >= targetCents;

    const [updatedGoal] = await tx
      .update(savingsGoals)
      .set({
        currentAmount: fromCents(newGoalCents),
        status: isCompleted ? 'completed' : 'active',
        completedAt: isCompleted && !goal.completedAt ? new Date() : goal.completedAt,
      })
      .where(eq(savingsGoals.id, goal.id))
      .returning();

    return { contribution, goal: updatedGoal, prevGoalCents, newGoalCents, targetCents };
  });

  // Check milestone notifications
  const prefsRows = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, params.userId));
  if (prefsRows[0]?.notifySavingsMilestones && result.targetCents > 0) {
    const prevPct = (result.prevGoalCents / result.targetCents) * 100;
    const newPct = (result.newGoalCents / result.targetCents) * 100;
    for (const milestone of [25, 50, 75, 100]) {
      if (prevPct < milestone && newPct >= milestone) {
        await createDedupNotification({
          userId: params.userId,
          type: 'savings_milestone',
          title:
            milestone === 100
              ? `Goal completed: ${result.goal.name}`
              : `${milestone}% milestone reached: ${result.goal.name}`,
          message:
            milestone === 100
              ? `Congratulations! You reached 100% of your ${result.goal.name} savings target.`
              : `Your ${result.goal.name} goal is now ${Math.round(newPct)}% funded.`,
          severity: 'success',
          entityType: 'savings_goal',
          entityId: result.goal.id,
          dedupKey: `goal_milestone:${result.goal.id}:${milestone}`,
        });
      }
    }
  }

  await evaluateUserAlerts(params.userId);
  return result;
}
