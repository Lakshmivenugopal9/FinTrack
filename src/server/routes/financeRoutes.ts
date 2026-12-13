import { Router } from 'express';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  accounts,
  budgetCategories,
  budgets,
  categories,
  customLabels,
  literacyProgress,
  notifications,
  plannedPayments,
  recurringTransactions,
  savingsContributions,
  savingsGoals,
  transactionLabels,
  transactions,
  transfers,
  userPreferences,
  users,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  build30DayBalanceSeries,
  computeBudgetsWithProgress,
  convertCurrency,
  evaluateUserAlerts,
  getCurrencyRateMap,
  getUserGoalsWithStats,
} from '../finance.ts';
import {
  contributeToSavingsGoal,
  createBalanceAdjustment,
  createLedgerTransaction,
  deleteAtomicTransfer,
  deleteLedgerTransaction,
  executeAtomicTransfer,
  payPlannedPaymentAtomically,
  processDueRecurringForUser,
  updateLedgerTransaction,
} from '../ledger.ts';
import {
  fromCents,
  isValidDateStr,
  sanitizeText,
  toCents,
  todayIsoDate,
  toNumber,
} from '../security.ts';

export const financeRouter = Router();

financeRouter.use(requireAuth);

// --- DASHBOARD ---
financeRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    await processDueRecurringForUser(userId);
    await evaluateUserAlerts(userId);

    const [prefs] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    const preferredCurrency =
      sanitizeText(req.query['currency'], 8).toUpperCase() || prefs?.preferredCurrency || 'INR';

    const today = todayIsoDate();
    const defaultStart = `${today.slice(0, 7)}-01`;
    const startDate =
      typeof req.query['startDate'] === 'string' && isValidDateStr(req.query['startDate'])
        ? req.query['startDate']
        : defaultStart;
    const endDate =
      typeof req.query['endDate'] === 'string' && isValidDateStr(req.query['endDate'])
        ? req.query['endDate']
        : today;

    const rates = await getCurrencyRateMap();
    const userAccounts = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.isArchived, false)));

    let totalAvailableBalance = 0;
    let physicalWalletCash = 0;
    let bankAccountBalances = 0;

    const accountsWithConverted = userAccounts.map((acc) => {
      const bal = toNumber(acc.currentBalance);
      const converted = convertCurrency(bal, acc.currency, preferredCurrency, rates);
      totalAvailableBalance += converted;
      if (acc.type === 'wallet') {
        physicalWalletCash += converted;
      } else if (acc.type === 'bank') {
        bankAccountBalances += converted;
      }
      return {
        ...acc,
        currentBalance: bal,
        initialBalance: toNumber(acc.initialBalance),
        convertedBalance: Math.round(converted * 100) / 100,
      };
    });

    const allUserTxs = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.date), desc(transactions.id));

    let periodIncome = 0;
    let periodExpenses = 0;
    const categoryTotals: Record<string, { name: string; amount: number; color: string }> = {};
    const dailyFlow: Record<string, { date: string; income: number; expense: number }> = {};

    for (const tx of allUserTxs) {
      if (tx.date < startDate || tx.date > endDate) continue;
      if (tx.type !== 'income' && tx.type !== 'expense') continue;
      const amt = convertCurrency(toNumber(tx.amount), tx.currency, preferredCurrency, rates);
      if (!dailyFlow[tx.date]) {
        dailyFlow[tx.date] = { date: tx.date, income: 0, expense: 0 };
      }
      if (tx.type === 'income') {
        periodIncome += amt;
        dailyFlow[tx.date].income = Math.round((dailyFlow[tx.date].income + amt) * 100) / 100;
      } else {
        periodExpenses += amt;
        dailyFlow[tx.date].expense = Math.round((dailyFlow[tx.date].expense + amt) * 100) / 100;
        const catKey = tx.categoryName || 'General';
        if (!categoryTotals[catKey]) {
          categoryTotals[catKey] = { name: catKey, amount: 0, color: tx.color || '#0F172A' };
        }
        categoryTotals[catKey].amount = Math.round((categoryTotals[catKey].amount + amt) * 100) / 100;
      }
    }

    // 30-day total balance graph across all accounts
    const normalizedTxsForSeries = allUserTxs.map((tx) => {
      const acc = userAccounts.find((a) => a.id === tx.accountId);
      const sourceCurr = acc?.currency || tx.currency;
      const signed = convertCurrency(toNumber(tx.signedDelta), sourceCurr, preferredCurrency, rates);
      return { date: tx.date, signedDelta: signed };
    });
    const balance30Day = build30DayBalanceSeries(
      Math.round(totalAvailableBalance * 100) / 100,
      normalizedTxsForSeries,
    );

    const recentTransactions = allUserTxs.slice(0, 8).map((tx) => ({
      ...tx,
      amount: toNumber(tx.amount),
      signedDelta: toNumber(tx.signedDelta),
      accountName: userAccounts.find((a) => a.id === tx.accountId)?.name ?? 'Account',
    }));

    const budgetProgress = await computeBudgetsWithProgress(userId, preferredCurrency);
    const goalProgress = await getUserGoalsWithStats(userId);

    const upcomingPayments = await db
      .select()
      .from(plannedPayments)
      .where(and(eq(plannedPayments.userId, userId), eq(plannedPayments.status, 'pending')))
      .orderBy(plannedPayments.dueDate);

    const alerts = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
      .orderBy(desc(notifications.createdAt))
      .limit(6);

    const monthlySavings = Math.round((periodIncome - periodExpenses) * 100) / 100;
    const savingsRatePct =
      periodIncome > 0 ? Math.round((monthlySavings / periodIncome) * 1000) / 10 : 0;

    res.json({
      currency: preferredCurrency,
      dateRange: { startDate, endDate },
      summary: {
        totalAvailableBalance: Math.round(totalAvailableBalance * 100) / 100,
        physicalWalletCash: Math.round(physicalWalletCash * 100) / 100,
        bankAccountBalances: Math.round(bankAccountBalances * 100) / 100,
        totalIncome: Math.round(periodIncome * 100) / 100,
        totalExpenses: Math.round(periodExpenses * 100) / 100,
        monthlySavings,
        savingsRatePct,
      },
      accounts: accountsWithConverted,
      balance30Day,
      incomeVsExpenseSeries: Object.values(dailyFlow).sort((a, b) => a.date.localeCompare(b.date)),
      expenseByCategory: Object.values(categoryTotals).sort((a, b) => b.amount - a.amount),
      recentTransactions,
      budgets: budgetProgress,
      savingsGoals: goalProgress,
      upcomingPlannedPayments: upcomingPayments.slice(0, 5).map((p) => ({
        ...p,
        amount: toNumber(p.amount),
      })),
      alerts,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Unable to load dashboard metrics.' });
  }
});

// --- ACCOUNTS ---
financeRouter.get('/accounts', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const rows = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.isArchived, false)))
      .orderBy(accounts.createdAt);

    const allTxs = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.date), desc(transactions.id));

    const enriched = rows.map((acc) => {
      const accTxs = allTxs.filter((t) => t.accountId === acc.id);
      const { series, changePct } = build30DayBalanceSeries(toNumber(acc.currentBalance), accTxs);
      let totalIn = 0;
      let totalOut = 0;
      for (const t of accTxs) {
        if (t.type === 'income') totalIn += toNumber(t.signedDelta);
        if (t.type === 'expense') totalOut += Math.abs(toNumber(t.signedDelta));
      }
      return {
        ...acc,
        initialBalance: toNumber(acc.initialBalance),
        currentBalance: toNumber(acc.currentBalance),
        lowBalanceAlert: acc.lowBalanceAlert !== null ? toNumber(acc.lowBalanceAlert) : null,
        highBalanceAlert: acc.highBalanceAlert !== null ? toNumber(acc.highBalanceAlert) : null,
        balanceHistory30d: series,
        changePct30d: changePct,
        totalIncome: Math.round(totalIn * 100) / 100,
        totalExpenses: Math.round(totalOut * 100) / 100,
        transactionCount: accTxs.length,
      };
    });

    res.json({ accounts: enriched });
  } catch (error) {
    console.error('List accounts failed:', error);
    res.status(500).json({ error: 'Unable to load accounts.' });
  }
});

financeRouter.get('/accounts/:id', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const id = Number(req.params['id']);
    const [acc] = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const accTxs = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, acc.id), eq(transactions.userId, userId)))
      .orderBy(desc(transactions.date), desc(transactions.id));

    const { series, changePct } = build30DayBalanceSeries(toNumber(acc.currentBalance), accTxs);

    res.json({
      account: {
        ...acc,
        initialBalance: toNumber(acc.initialBalance),
        currentBalance: toNumber(acc.currentBalance),
        lowBalanceAlert: acc.lowBalanceAlert !== null ? toNumber(acc.lowBalanceAlert) : null,
        highBalanceAlert: acc.highBalanceAlert !== null ? toNumber(acc.highBalanceAlert) : null,
        balanceHistory30d: series,
        changePct30d: changePct,
      },
      transactions: accTxs.map((t) => ({
        ...t,
        amount: toNumber(t.amount),
        signedDelta: toNumber(t.signedDelta),
      })),
    });
  } catch (error) {
    console.error('Get account detail failed:', error);
    res.status(500).json({ error: 'Unable to load account details.' });
  }
});

financeRouter.post('/accounts', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const name = sanitizeText(req.body?.name, 80);
    const type = ['wallet', 'bank', 'custom'].includes(req.body?.type) ? req.body.type : 'bank';
    const currency = sanitizeText(req.body?.currency, 8).toUpperCase() || 'INR';
    const initialBalance = Number(req.body?.initialBalance ?? 0);
    const description = sanitizeText(req.body?.description, 240);
    const color = sanitizeText(req.body?.color, 20) || '#0F172A';
    const lowBalanceAlert =
      req.body?.lowBalanceAlert !== undefined && req.body.lowBalanceAlert !== '' && req.body.lowBalanceAlert !== null
        ? fromCents(toCents(Number(req.body.lowBalanceAlert)))
        : null;
    const highBalanceAlert =
      req.body?.highBalanceAlert !== undefined && req.body.highBalanceAlert !== '' && req.body.highBalanceAlert !== null
        ? fromCents(toCents(Number(req.body.highBalanceAlert)))
        : null;

    if (!name) {
      res.status(400).json({ error: 'Account name is required.' });
      return;
    }
    if (!Number.isFinite(initialBalance)) {
      res.status(400).json({ error: 'Initial balance must be a valid number.' });
      return;
    }

    const balStr = fromCents(toCents(initialBalance));
    const [created] = await db
      .insert(accounts)
      .values({
        userId,
        name,
        type,
        currency,
        initialBalance: balStr,
        currentBalance: balStr,
        description,
        lowBalanceAlert,
        highBalanceAlert,
        color,
      })
      .returning();

    await evaluateUserAlerts(userId);
    res.status(201).json({
      account: {
        ...created,
        initialBalance: toNumber(created.initialBalance),
        currentBalance: toNumber(created.currentBalance),
      },
    });
  } catch (error) {
    console.error('Create account failed:', error);
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

financeRouter.patch('/accounts/:id', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const id = Number(req.params['id']);

    // Explicitly forbid direct editing of currentBalance / initialBalance
    if (req.body?.currentBalance !== undefined || req.body?.initialBalance !== undefined) {
      res.status(403).json({
        error:
          'Account balances cannot be edited directly. Record a transaction or transparent balance adjustment instead.',
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
    if (!existing) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const lowBalanceAlert =
      req.body?.lowBalanceAlert === null || req.body?.lowBalanceAlert === ''
        ? null
        : req.body?.lowBalanceAlert !== undefined
          ? fromCents(toCents(Number(req.body.lowBalanceAlert)))
          : existing.lowBalanceAlert;
    const highBalanceAlert =
      req.body?.highBalanceAlert === null || req.body?.highBalanceAlert === ''
        ? null
        : req.body?.highBalanceAlert !== undefined
          ? fromCents(toCents(Number(req.body.highBalanceAlert)))
          : existing.highBalanceAlert;

    const [updated] = await db
      .update(accounts)
      .set({
        name: sanitizeText(req.body?.name, 80) || existing.name,
        description:
          req.body?.description !== undefined
            ? sanitizeText(req.body.description, 240)
            : existing.description,
        color: sanitizeText(req.body?.color, 20) || existing.color,
        lowBalanceAlert,
        highBalanceAlert,
        updatedAt: new Date(),
      })
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
      .returning();

    await evaluateUserAlerts(userId);
    res.json({ account: updated });
  } catch (error) {
    console.error('Update account failed:', error);
    res.status(500).json({ error: 'Unable to update account.' });
  }
});

financeRouter.post('/accounts/:id/adjust', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const id = Number(req.params['id']);
    const newBalance = Number(req.body?.newBalance);
    const reason = sanitizeText(req.body?.reason, 200);
    if (!Number.isFinite(newBalance)) {
      res.status(400).json({ error: 'A valid target balance is required.' });
      return;
    }
    const result = await createBalanceAdjustment({
      userId,
      accountId: id,
      newBalance,
      reason,
    });
    res.status(201).json(result);
  } catch (error) {
    console.error('Balance adjustment failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Adjustment failed.' });
  }
});

financeRouter.delete('/accounts/:id', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const id = Number(req.params['id']);
    await db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete account failed:', error);
    res.status(500).json({ error: 'Unable to delete account.' });
  }
});

// --- TRANSACTIONS (INCOME & EXPENSE) ---
financeRouter.get('/transactions', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    await processDueRecurringForUser(userId);

    const typeFilter = sanitizeText(req.query['type'], 30);
    const accountIdFilter = req.query['accountId'] ? Number(req.query['accountId']) : null;
    const categoryIdFilter = req.query['categoryId'] ? Number(req.query['categoryId']) : null;
    const startDate = typeof req.query['startDate'] === 'string' ? req.query['startDate'] : '';
    const endDate = typeof req.query['endDate'] === 'string' ? req.query['endDate'] : '';
    const search = sanitizeText(req.query['search'], 100).toLowerCase();

    const rows = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.date), desc(transactions.id));

    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
    const accMap = new Map(userAccounts.map((a) => [a.id, a]));

    const txIds = rows.map((r) => r.id);
    const labelLinks = txIds.length
      ? await db
          .select({
            transactionId: transactionLabels.transactionId,
            labelId: customLabels.id,
            name: customLabels.name,
            color: customLabels.color,
          })
          .from(transactionLabels)
          .innerJoin(customLabels, eq(transactionLabels.labelId, customLabels.id))
          .where(inArray(transactionLabels.transactionId, txIds))
      : [];

    const labelsByTx = new Map<number, Array<{ id: number; name: string; color: string }>>();
    for (const l of labelLinks) {
      const list = labelsByTx.get(l.transactionId) || [];
      list.push({ id: l.labelId, name: l.name, color: l.color });
      labelsByTx.set(l.transactionId, list);
    }

    const filtered = rows
      .filter((t) => {
        if (typeFilter && t.type !== typeFilter) return false;
        if (accountIdFilter && t.accountId !== accountIdFilter) return false;
        if (categoryIdFilter && t.categoryId !== categoryIdFilter) return false;
        if (startDate && t.date < startDate) return false;
        if (endDate && t.date > endDate) return false;
        if (search) {
          const hay = `${t.name} ${t.categoryName} ${t.counterparty} ${t.notes}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((t) => ({
        ...t,
        amount: toNumber(t.amount),
        signedDelta: toNumber(t.signedDelta),
        accountName: accMap.get(t.accountId)?.name ?? 'Account',
        labels: labelsByTx.get(t.id) ?? [],
      }));

    res.json({ transactions: filtered });
  } catch (error) {
    console.error('List transactions failed:', error);
    res.status(500).json({ error: 'Unable to load transactions.' });
  }
});

financeRouter.post('/transactions', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const type = req.body?.type === 'income' ? 'income' : req.body?.type === 'expense' ? 'expense' : null;
    if (!type) {
      res.status(400).json({ error: 'Transaction type must be income or expense.' });
      return;
    }

    const name = sanitizeText(req.body?.name, 100);
    const amount = Number(req.body?.amount);
    const accountId = Number(req.body?.accountId);
    const date = isValidDateStr(req.body?.date) ? req.body.date : todayIsoDate();
    if (!name || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(accountId)) {
      res.status(400).json({ error: 'Name, positive amount, and account are required.' });
      return;
    }

    const created = await createLedgerTransaction({
      userId,
      accountId,
      type,
      name,
      categoryId: req.body?.categoryId ? Number(req.body.categoryId) : null,
      categoryName: sanitizeText(req.body?.categoryName, 60) || 'General',
      amount,
      currency: sanitizeText(req.body?.currency, 8).toUpperCase() || 'INR',
      paymentMethod: sanitizeText(req.body?.paymentMethod, 40) || 'Cash',
      counterparty: sanitizeText(req.body?.counterparty, 100),
      date,
      notes: sanitizeText(req.body?.notes, 300),
      color: sanitizeText(req.body?.color, 20) || (type === 'income' ? '#16A34A' : '#0F172A'),
      labelIds: Array.isArray(req.body?.labelIds) ? req.body.labelIds.map(Number) : [],
      isRecurring: Boolean(req.body?.isRecurring),
      frequency: sanitizeText(req.body?.frequency, 20) || 'monthly',
      fixedDay: req.body?.fixedDay ? Number(req.body.fixedDay) : null,
    });

    res.status(201).json({ transaction: created });
  } catch (error) {
    console.error('Create transaction failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to save transaction.' });
  }
});

financeRouter.patch('/transactions/:id', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const transactionId = Number(req.params['id']);
    const name = sanitizeText(req.body?.name, 100);
    const amount = Number(req.body?.amount);
    const accountId = Number(req.body?.accountId);
    const date = isValidDateStr(req.body?.date) ? req.body.date : todayIsoDate();

    if (!name || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(accountId)) {
      res.status(400).json({ error: 'Name, positive amount, and account are required.' });
      return;
    }

    const updated = await updateLedgerTransaction({
      userId,
      transactionId,
      accountId,
      name,
      categoryId: req.body?.categoryId ? Number(req.body.categoryId) : null,
      categoryName: sanitizeText(req.body?.categoryName, 60),
      amount,
      currency: sanitizeText(req.body?.currency, 8).toUpperCase() || 'INR',
      paymentMethod: sanitizeText(req.body?.paymentMethod, 40) || 'Cash',
      counterparty: sanitizeText(req.body?.counterparty, 100),
      date,
      notes: sanitizeText(req.body?.notes, 300),
      color: sanitizeText(req.body?.color, 20) || '#0F172A',
      labelIds: Array.isArray(req.body?.labelIds) ? req.body.labelIds.map(Number) : undefined,
    });

    res.json({ transaction: updated });
  } catch (error) {
    console.error('Update transaction failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to update transaction.' });
  }
});

financeRouter.delete('/transactions/:id', async (req: AuthRequest, res) => {
  try {
    await deleteLedgerTransaction(req.authUser!.id, Number(req.params['id']));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete transaction failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to delete transaction.' });
  }
});

// --- CATEGORIES & CUSTOM LABELS ---
financeRouter.get('/categories', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, req.authUser!.id))
      .orderBy(categories.type, categories.name);
    res.json({ categories: rows });
  } catch (error) {
    console.error('List categories failed:', error);
    res.status(500).json({ error: 'Unable to load categories.' });
  }
});

financeRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const name = sanitizeText(req.body?.name, 50);
    const type = req.body?.type === 'income' ? 'income' : 'expense';
    const color = sanitizeText(req.body?.color, 20) || '#0F172A';
    const icon = sanitizeText(req.body?.icon, 30) || 'tag';
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const [created] = await db
      .insert(categories)
      .values({ userId: req.authUser!.id, name, type, color, icon, isDefault: false })
      .returning();
    res.status(201).json({ category: created });
  } catch (error) {
    console.error('Create category failed:', error);
    res.status(500).json({ error: 'Unable to create category.' });
  }
});

financeRouter.delete('/categories/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(categories)
      .where(and(eq(categories.id, Number(req.params['id'])), eq(categories.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete category failed:', error);
    res.status(500).json({ error: 'Unable to delete category.' });
  }
});

financeRouter.get('/labels', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(customLabels)
      .where(eq(customLabels.userId, req.authUser!.id))
      .orderBy(customLabels.name);
    res.json({ labels: rows });
  } catch (error) {
    console.error('List labels failed:', error);
    res.status(500).json({ error: 'Unable to load custom labels.' });
  }
});

financeRouter.post('/labels', async (req: AuthRequest, res) => {
  try {
    const name = sanitizeText(req.body?.name, 40);
    const color = sanitizeText(req.body?.color, 20) || '#334155';
    if (!name) {
      res.status(400).json({ error: 'Label name is required.' });
      return;
    }
    const [created] = await db
      .insert(customLabels)
      .values({ userId: req.authUser!.id, name, color })
      .returning();
    res.status(201).json({ label: created });
  } catch (error) {
    console.error('Create label failed:', error);
    res.status(500).json({ error: 'Unable to create label.' });
  }
});

financeRouter.delete('/labels/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(customLabels)
      .where(and(eq(customLabels.id, Number(req.params['id'])), eq(customLabels.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete label failed:', error);
    res.status(500).json({ error: 'Unable to delete label.' });
  }
});

// --- RECURRING TRANSACTIONS ---
financeRouter.get('/recurring', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.userId, req.authUser!.id))
      .orderBy(recurringTransactions.nextRunDate);
    res.json({ recurring: rows.map((r) => ({ ...r, amount: toNumber(r.amount) })) });
  } catch (error) {
    console.error('List recurring failed:', error);
    res.status(500).json({ error: 'Unable to load recurring schedules.' });
  }
});

financeRouter.patch('/recurring/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const [updated] = await db
      .update(recurringTransactions)
      .set({ isActive: Boolean(req.body?.isActive) })
      .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, req.authUser!.id)))
      .returning();
    res.json({ recurring: updated });
  } catch (error) {
    console.error('Update recurring failed:', error);
    res.status(500).json({ error: 'Unable to update recurring schedule.' });
  }
});

financeRouter.delete('/recurring/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(recurringTransactions)
      .where(
        and(
          eq(recurringTransactions.id, Number(req.params['id'])),
          eq(recurringTransactions.userId, req.authUser!.id),
        ),
      );
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete recurring failed:', error);
    res.status(500).json({ error: 'Unable to delete recurring schedule.' });
  }
});

// --- TRANSFERS ---
financeRouter.get('/transfers', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const rows = await db
      .select()
      .from(transfers)
      .where(eq(transfers.userId, userId))
      .orderBy(desc(transfers.date), desc(transfers.id));
    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
    const accMap = new Map(userAccounts.map((a) => [a.id, a]));

    res.json({
      transfers: rows.map((t) => ({
        ...t,
        amount: toNumber(t.amount),
        convertedAmount: toNumber(t.convertedAmount),
        fromAccountName: accMap.get(t.fromAccountId)?.name ?? 'Source',
        fromAccountType: accMap.get(t.fromAccountId)?.type ?? 'bank',
        fromCurrency: accMap.get(t.fromAccountId)?.currency ?? 'INR',
        toAccountName: accMap.get(t.toAccountId)?.name ?? 'Destination',
        toAccountType: accMap.get(t.toAccountId)?.type ?? 'bank',
        toCurrency: accMap.get(t.toAccountId)?.currency ?? 'INR',
      })),
    });
  } catch (error) {
    console.error('List transfers failed:', error);
    res.status(500).json({ error: 'Unable to load transfers.' });
  }
});

financeRouter.post('/transfers', async (req: AuthRequest, res) => {
  try {
    const fromAccountId = Number(req.body?.fromAccountId);
    const toAccountId = Number(req.body?.toAccountId);
    const amount = Number(req.body?.amount);
    const date = isValidDateStr(req.body?.date) ? req.body.date : todayIsoDate();
    const notes = sanitizeText(req.body?.notes, 240);

    const created = await executeAtomicTransfer({
      userId: req.authUser!.id,
      fromAccountId,
      toAccountId,
      amount,
      date,
      notes,
    });
    res.status(201).json({ transfer: created });
  } catch (error) {
    console.error('Transfer failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to execute transfer.' });
  }
});

financeRouter.delete('/transfers/:id', async (req: AuthRequest, res) => {
  try {
    await deleteAtomicTransfer(req.authUser!.id, Number(req.params['id']));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete transfer failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to reverse transfer.' });
  }
});

// --- PLANNED PAYMENTS ---
financeRouter.get('/planned-payments', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const rows = await db
      .select()
      .from(plannedPayments)
      .where(eq(plannedPayments.userId, userId))
      .orderBy(plannedPayments.status, plannedPayments.dueDate);
    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
    const accMap = new Map(userAccounts.map((a) => [a.id, a]));

    res.json({
      plannedPayments: rows.map((p) => ({
        ...p,
        amount: toNumber(p.amount),
        accountName: accMap.get(p.accountId)?.name ?? 'Account',
      })),
    });
  } catch (error) {
    console.error('List planned payments failed:', error);
    res.status(500).json({ error: 'Unable to load planned payments.' });
  }
});

financeRouter.post('/planned-payments', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const name = sanitizeText(req.body?.name, 100);
    const amount = Number(req.body?.amount);
    const accountId = Number(req.body?.accountId);
    const dueDate = isValidDateStr(req.body?.dueDate) ? req.body.dueDate : todayIsoDate();
    if (!name || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(accountId)) {
      res.status(400).json({ error: 'Name, positive amount, and account are required.' });
      return;
    }

    const [acc] = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)));
    if (!acc) {
      res.status(404).json({ error: 'Payment account not found.' });
      return;
    }

    const [created] = await db
      .insert(plannedPayments)
      .values({
        userId,
        name,
        amount: fromCents(toCents(amount)),
        currency: sanitizeText(req.body?.currency, 8).toUpperCase() || acc.currency,
        categoryId: req.body?.categoryId ? Number(req.body.categoryId) : null,
        categoryName: sanitizeText(req.body?.categoryName, 60) || 'Utilities & Bills',
        dueDate,
        accountId,
        notes: sanitizeText(req.body?.notes, 240),
        reminderEnabled: req.body?.reminderEnabled !== false,
        reminderDaysBefore: Math.max(0, Math.min(30, Number(req.body?.reminderDaysBefore ?? 3))),
      })
      .returning();

    await evaluateUserAlerts(userId);
    res.status(201).json({ plannedPayment: { ...created, amount: toNumber(created.amount) } });
  } catch (error) {
    console.error('Create planned payment failed:', error);
    res.status(500).json({ error: 'Unable to schedule payment.' });
  }
});

financeRouter.post('/planned-payments/:id/pay', async (req: AuthRequest, res) => {
  try {
    const result = await payPlannedPaymentAtomically(req.authUser!.id, Number(req.params['id']));
    res.json(result);
  } catch (error) {
    console.error('Pay planned payment failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to mark as paid.' });
  }
});

financeRouter.delete('/planned-payments/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(plannedPayments)
      .where(
        and(eq(plannedPayments.id, Number(req.params['id'])), eq(plannedPayments.userId, req.authUser!.id)),
      );
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete planned payment failed:', error);
    res.status(500).json({ error: 'Unable to remove planned payment.' });
  }
});

// --- BUDGETS ---
financeRouter.get('/budgets', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const list = await computeBudgetsWithProgress(userId, prefs?.preferredCurrency);
    res.json({ budgets: list });
  } catch (error) {
    console.error('List budgets failed:', error);
    res.status(500).json({ error: 'Unable to load budgets.' });
  }
});

financeRouter.post('/budgets', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const name = sanitizeText(req.body?.name, 80);
    const periodType = ['weekly', 'monthly', 'custom'].includes(req.body?.periodType)
      ? req.body.periodType
      : 'monthly';
    const startDate = isValidDateStr(req.body?.startDate) ? req.body.startDate : todayIsoDate();
    const endDate = isValidDateStr(req.body?.endDate) ? req.body.endDate : todayIsoDate();
    const limitAmount = Number(req.body?.limitAmount);
    const categoryIds: number[] = Array.isArray(req.body?.categoryIds)
      ? req.body.categoryIds.map(Number).filter(Number.isFinite)
      : [];

    if (!name || !Number.isFinite(limitAmount) || limitAmount <= 0) {
      res.status(400).json({ error: 'Budget name and positive limit amount are required.' });
      return;
    }

    const created = await db.transaction(async (tx) => {
      const [b] = await tx
        .insert(budgets)
        .values({
          userId,
          name,
          periodType,
          startDate,
          endDate,
          limitAmount: fromCents(toCents(limitAmount)),
          currency: sanitizeText(req.body?.currency, 8).toUpperCase() || 'INR',
          color: sanitizeText(req.body?.color, 20) || '#0F172A',
          notes: sanitizeText(req.body?.notes, 240),
          alertThresholdPct: Math.max(10, Math.min(99, Number(req.body?.alertThresholdPct ?? 80))),
        })
        .returning();

      if (categoryIds.length > 0) {
        await tx
          .insert(budgetCategories)
          .values(categoryIds.map((categoryId) => ({ budgetId: b.id, categoryId })))
          .onConflictDoNothing();
      }
      return b;
    });

    await evaluateUserAlerts(userId);
    res.status(201).json({ budget: created });
  } catch (error) {
    console.error('Create budget failed:', error);
    res.status(500).json({ error: 'Unable to create budget.' });
  }
});

financeRouter.delete('/budgets/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(budgets)
      .where(and(eq(budgets.id, Number(req.params['id'])), eq(budgets.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete budget failed:', error);
    res.status(500).json({ error: 'Unable to delete budget.' });
  }
});

// --- SAVINGS GOALS ---
financeRouter.get('/savings-goals', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const goals = await getUserGoalsWithStats(userId);
    const contribs = await db
      .select()
      .from(savingsContributions)
      .where(eq(savingsContributions.userId, userId))
      .orderBy(desc(savingsContributions.date), desc(savingsContributions.id));

    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, userId));
    const accMap = new Map(userAccounts.map((a) => [a.id, a]));

    const enriched = goals.map((g) => ({
      ...g,
      contributions: contribs
        .filter((c) => c.goalId === g.id)
        .map((c) => ({
          ...c,
          amount: toNumber(c.amount),
          convertedAmount: toNumber(c.convertedAmount),
          accountName: accMap.get(c.accountId)?.name ?? 'Account',
          accountCurrency: accMap.get(c.accountId)?.currency ?? g.currency,
        })),
    }));

    res.json({ goals: enriched });
  } catch (error) {
    console.error('List savings goals failed:', error);
    res.status(500).json({ error: 'Unable to load savings goals.' });
  }
});

financeRouter.post('/savings-goals', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const name = sanitizeText(req.body?.name, 80);
    const purpose = sanitizeText(req.body?.purpose, 160);
    const targetAmount = Number(req.body?.targetAmount);
    const initialAmount = Math.max(0, Number(req.body?.initialAmount ?? 0));
    const targetDate = isValidDateStr(req.body?.targetDate) ? req.body.targetDate : todayIsoDate();
    if (!name || !Number.isFinite(targetAmount) || targetAmount <= 0) {
      res.status(400).json({ error: 'Goal name and positive target amount are required.' });
      return;
    }

    const completed = initialAmount >= targetAmount;
    const [created] = await db
      .insert(savingsGoals)
      .values({
        userId,
        name,
        purpose,
        targetAmount: fromCents(toCents(targetAmount)),
        initialAmount: fromCents(toCents(initialAmount)),
        currentAmount: fromCents(toCents(initialAmount)),
        currency: sanitizeText(req.body?.currency, 8).toUpperCase() || 'INR',
        targetDate,
        icon: sanitizeText(req.body?.icon, 30) || 'target',
        color: sanitizeText(req.body?.color, 20) || '#16A34A',
        notes: sanitizeText(req.body?.notes, 240),
        status: completed ? 'completed' : 'active',
        completedAt: completed ? new Date() : null,
      })
      .returning();

    res.status(201).json({ goal: created });
  } catch (error) {
    console.error('Create savings goal failed:', error);
    res.status(500).json({ error: 'Unable to create savings goal.' });
  }
});

financeRouter.post('/savings-goals/:id/contribute', async (req: AuthRequest, res) => {
  try {
    const goalId = Number(req.params['id']);
    const accountId = Number(req.body?.accountId);
    const amount = Number(req.body?.amount);
    const date = isValidDateStr(req.body?.date) ? req.body.date : todayIsoDate();
    const notes = sanitizeText(req.body?.notes, 200);

    const result = await contributeToSavingsGoal({
      userId: req.authUser!.id,
      goalId,
      accountId,
      amount,
      date,
      notes,
    });
    res.status(201).json(result);
  } catch (error) {
    console.error('Savings contribution failed:', error);
    res.status(400).json({ error: error instanceof Error ? error.message : 'Contribution failed.' });
  }
});

financeRouter.delete('/savings-goals/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, Number(req.params['id'])), eq(savingsGoals.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete goal failed:', error);
    res.status(500).json({ error: 'Unable to delete savings goal.' });
  }
});

// --- ANALYTICS & INSIGHTS ---
financeRouter.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const [prefs] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    const currency = sanitizeText(req.query['currency'], 8).toUpperCase() || prefs?.preferredCurrency || 'INR';
    const rates = await getCurrencyRateMap();

    const allTxs = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(transactions.date);

    const monthlyMap: Record<string, { month: string; income: number; expense: number; savings: number }> = {};
    const categoryTotals: Record<string, { name: string; amount: number; count: number; color: string }> = {};
    const expenseAmounts: Array<{ id: number; name: string; amount: number; date: string; category: string }> = [];

    const currentYear = todayIsoDate().slice(0, 4);
    const currentMonth = todayIsoDate().slice(0, 7);
    let yearlyIncome = 0;
    let yearlyExpense = 0;

    for (const tx of allTxs) {
      if (tx.type !== 'income' && tx.type !== 'expense') continue;
      const amt = convertCurrency(toNumber(tx.amount), tx.currency, currency, rates);
      const month = tx.date.slice(0, 7);
      if (!monthlyMap[month]) {
        monthlyMap[month] = { month, income: 0, expense: 0, savings: 0 };
      }
      if (tx.type === 'income') {
        monthlyMap[month].income = Math.round((monthlyMap[month].income + amt) * 100) / 100;
        if (tx.date.startsWith(currentYear)) yearlyIncome += amt;
      } else {
        monthlyMap[month].expense = Math.round((monthlyMap[month].expense + amt) * 100) / 100;
        if (tx.date.startsWith(currentYear)) yearlyExpense += amt;

        const catName = tx.categoryName || 'General';
        if (!categoryTotals[catName]) {
          categoryTotals[catName] = { name: catName, amount: 0, count: 0, color: tx.color || '#0F172A' };
        }
        categoryTotals[catName].amount = Math.round((categoryTotals[catName].amount + amt) * 100) / 100;
        categoryTotals[catName].count += 1;
        expenseAmounts.push({ id: tx.id, name: tx.name, amount: amt, date: tx.date, category: catName });
      }
    }

    const monthlySeries = Object.values(monthlyMap)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        ...m,
        savings: Math.round((m.income - m.expense) * 100) / 100,
        savingsRate: m.income > 0 ? Math.round(((m.income - m.expense) / m.income) * 1000) / 10 : 0,
      }));

    const curMonthStats = monthlyMap[currentMonth] || {
      month: currentMonth,
      income: 0,
      expense: 0,
      savings: 0,
    };
    const curSavingsPct =
      curMonthStats.income > 0
        ? Math.round(((curMonthStats.income - curMonthStats.expense) / curMonthStats.income) * 1000) / 10
        : 0;

    // Detect unusually high expenses (> 2x average expense when >= 4 expenses exist)
    const avgExpense =
      expenseAmounts.length > 0
        ? expenseAmounts.reduce((sum, e) => sum + e.amount, 0) / expenseAmounts.length
        : 0;
    const highExpenses =
      expenseAmounts.length >= 4
        ? expenseAmounts.filter((e) => e.amount > avgExpense * 2.1).slice(0, 5)
        : [];

    const budgetsProgress = await computeBudgetsWithProgress(userId, currency);
    const goalsStats = await getUserGoalsWithStats(userId);

    // Derive strictly grounded factual insights from actual user records
    const insights: Array<{
      id: string;
      severity: 'info' | 'success' | 'warning' | 'danger';
      title: string;
      description: string;
    }> = [];

    if (curMonthStats.income > 0 && curMonthStats.expense > curMonthStats.income) {
      insights.push({
        id: 'deficit',
        severity: 'danger',
        title: 'Monthly expenses exceed income',
        description: `Expenses this month (${curMonthStats.expense.toFixed(2)} ${currency}) exceed recorded income (${curMonthStats.income.toFixed(2)} ${currency}). Review discretionary categories or pause non-essential outflows.`,
      });
    } else if (curMonthStats.income > 0) {
      insights.push({
        id: 'savings-rate',
        severity: curSavingsPct >= 20 ? 'success' : 'info',
        title: `Monthly savings rate is ${curSavingsPct}%`,
        description:
          curSavingsPct >= 20
            ? `You are retaining ${curSavingsPct}% of this month's income, meeting the 20% savings benchmark.`
            : `You are currently saving ${curSavingsPct}% of this month's income. Raising this toward 20% builds stronger emergency reserves.`,
      });
    }

    const sortedCategories = Object.values(categoryTotals).sort((a, b) => b.amount - a.amount);
    if (sortedCategories.length > 0) {
      const top = sortedCategories[0];
      insights.push({
        id: 'top-category',
        severity: 'info',
        title: `Highest spending category: ${top.name}`,
        description: `${top.name} accounts for ${top.amount.toFixed(2)} ${currency} across ${top.count} transaction${top.count === 1 ? '' : 's'}.`,
      });
    }

    for (const b of budgetsProgress) {
      if (b.status === 'exceeded') {
        insights.push({
          id: `b-exc-${b.id}`,
          severity: 'danger',
          title: `${b.name} budget exceeded`,
          description: `Spent ${b.spentAmount.toFixed(2)} ${b.currency} against a ${b.limitAmount.toFixed(2)} ${b.currency} limit (${b.percentage}%).`,
        });
      } else if (b.status === 'near_limit') {
        insights.push({
          id: `b-near-${b.id}`,
          severity: 'warning',
          title: `${b.name} budget at ${b.percentage}%`,
          description: `Only ${b.remainingAmount.toFixed(2)} ${b.currency} remains for this budget period.`,
        });
      }
    }

    for (const anomaly of highExpenses) {
      insights.push({
        id: `anom-${anomaly.id}`,
        severity: 'warning',
        title: `Unusually high expense: ${anomaly.name}`,
        description: `Recorded ${anomaly.amount.toFixed(2)} ${currency} on ${anomaly.date} in ${anomaly.category}, more than double your typical expense average of ${avgExpense.toFixed(2)} ${currency}.`,
      });
    }

    res.json({
      currency,
      monthlySeries,
      currentMonth: {
        ...curMonthStats,
        savings: Math.round((curMonthStats.income - curMonthStats.expense) * 100) / 100,
        savingsRatePct: curSavingsPct,
      },
      yearlySummary: {
        year: currentYear,
        totalIncome: Math.round(yearlyIncome * 100) / 100,
        totalExpense: Math.round(yearlyExpense * 100) / 100,
        netSavings: Math.round((yearlyIncome - yearlyExpense) * 100) / 100,
      },
      topCategories: sortedCategories,
      budgets: budgetsProgress,
      savingsGoals: goalsStats,
      insights,
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Unable to compute financial analysis.' });
  }
});

// --- FINANCIAL LITERACY PROGRESS ---
financeRouter.get('/literacy', async (req: AuthRequest, res) => {
  try {
    const progress = await db
      .select()
      .from(literacyProgress)
      .where(eq(literacyProgress.userId, req.authUser!.id));
    res.json({ progress });
  } catch (error) {
    console.error('Literacy fetch failed:', error);
    res.status(500).json({ error: 'Unable to load literacy progress.' });
  }
});

financeRouter.post('/literacy/:slug/complete', async (req: AuthRequest, res) => {
  try {
    const slug = sanitizeText(req.params['slug'], 80);
    const quizScore = req.body?.quizScore !== undefined ? Number(req.body.quizScore) : null;
    if (!slug) {
      res.status(400).json({ error: 'Lesson identifier is required.' });
      return;
    }

    const [saved] = await db
      .insert(literacyProgress)
      .values({
        userId: req.authUser!.id,
        lessonSlug: slug,
        completed: true,
        quizScore,
      })
      .onConflictDoUpdate({
        target: [literacyProgress.userId, literacyProgress.lessonSlug],
        set: { completed: true, quizScore, completedAt: new Date() },
      })
      .returning();

    res.json({ progress: saved });
  } catch (error) {
    console.error('Literacy update failed:', error);
    res.status(500).json({ error: 'Unable to save lesson progress.' });
  }
});

// --- NOTIFICATIONS ---
financeRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    await evaluateUserAlerts(req.authUser!.id);
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Load notifications failed:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

financeRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, Number(req.params['id'])), eq(notifications.userId, req.authUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

financeRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    res.status(500).json({ error: 'Unable to mark notifications as read.' });
  }
});

financeRouter.delete('/notifications/:id', async (req: AuthRequest, res) => {
  try {
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, Number(req.params['id'])), eq(notifications.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete notification failed:', error);
    res.status(500).json({ error: 'Unable to delete notification.' });
  }
});

// --- USER PREFERENCES & SETTINGS ---
financeRouter.patch('/preferences', async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const displayName = sanitizeText(req.body?.displayName, 80);

    if (displayName) {
      await db
        .update(users)
        .set({ displayName, updatedAt: new Date() })
        .where(eq(users.id, userId));
    }

    const [existing] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));

    const [updated] = await db
      .update(userPreferences)
      .set({
        baseCurrency:
          sanitizeText(req.body?.baseCurrency, 8).toUpperCase() || existing.baseCurrency,
        preferredCurrency:
          sanitizeText(req.body?.preferredCurrency, 8).toUpperCase() || existing.preferredCurrency,
        notifyLowBalance:
          req.body?.notifyLowBalance !== undefined
            ? Boolean(req.body.notifyLowBalance)
            : existing.notifyLowBalance,
        notifyHighBalance:
          req.body?.notifyHighBalance !== undefined
            ? Boolean(req.body.notifyHighBalance)
            : existing.notifyHighBalance,
        notifyBudgetNear:
          req.body?.notifyBudgetNear !== undefined
            ? Boolean(req.body.notifyBudgetNear)
            : existing.notifyBudgetNear,
        notifyBudgetExceeded:
          req.body?.notifyBudgetExceeded !== undefined
            ? Boolean(req.body.notifyBudgetExceeded)
            : existing.notifyBudgetExceeded,
        notifyUpcomingPayments:
          req.body?.notifyUpcomingPayments !== undefined
            ? Boolean(req.body.notifyUpcomingPayments)
            : existing.notifyUpcomingPayments,
        notifyRecurring:
          req.body?.notifyRecurring !== undefined
            ? Boolean(req.body.notifyRecurring)
            : existing.notifyRecurring,
        notifySavingsMilestones:
          req.body?.notifySavingsMilestones !== undefined
            ? Boolean(req.body.notifySavingsMilestones)
            : existing.notifySavingsMilestones,
        notifySummaries:
          req.body?.notifySummaries !== undefined
            ? Boolean(req.body.notifySummaries)
            : existing.notifySummaries,
        biometricLockEnabled:
          req.body?.biometricLockEnabled !== undefined
            ? Boolean(req.body.biometricLockEnabled)
            : existing.biometricLockEnabled,
        updatedAt: new Date(),
      })
      .where(eq(userPreferences.userId, userId))
      .returning();

    res.json({ preferences: updated });
  } catch (error) {
    console.error('Update preferences failed:', error);
    res.status(500).json({ error: 'Unable to update preferences.' });
  }
});
