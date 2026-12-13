import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  accounts,
  budgetCategories,
  budgets,
  categories,
  currencyRates,
  notifications,
  plannedPayments,
  savingsGoals,
  transactions,
  userPreferences,
} from '../db/schema.ts';
import { ensureCurrencyRates } from './seedUser.ts';
import { todayIsoDate, toNumber } from './security.ts';

export type RateMap = Record<string, { code: string; name: string; symbol: string; rateToInr: number }>;

export async function getCurrencyRateMap(): Promise<RateMap> {
  await ensureCurrencyRates();
  const rows = await db.select().from(currencyRates);
  const map: RateMap = {};
  for (const r of rows) {
    map[r.code] = {
      code: r.code,
      name: r.name,
      symbol: r.symbol,
      rateToInr: toNumber(r.rateToInr) || 1,
    };
  }
  if (!map['INR']) {
    map['INR'] = { code: 'INR', name: 'Indian Rupee', symbol: '₹', rateToInr: 1 };
  }
  return map;
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: RateMap,
): number {
  if (fromCurrency === toCurrency || amount === 0) {
    return Math.round(amount * 100) / 100;
  }
  const fromRate = rates[fromCurrency]?.rateToInr ?? 1;
  const toRate = rates[toCurrency]?.rateToInr ?? 1;
  const inr = amount * fromRate;
  const converted = inr / toRate;
  return Math.round(converted * 100) / 100;
}

export function build30DayBalanceSeries(
  currentBalance: number,
  accountTxs: Array<{ date: string; signedDelta: string | number }>,
): { series: Array<{ date: string; balance: number }>; changePct: number } {
  const today = new Date();
  const days: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }

  // Group signed deltas by date
  const deltasByDate: Record<string, number> = {};
  for (const tx of accountTxs) {
    const d = tx.date;
    deltasByDate[d] = (deltasByDate[d] ?? 0) + toNumber(tx.signedDelta);
  }

  // Walk backwards from today's balance: balance at end of day d_i = balance at end of d_{i+1} - delta(d_{i+1})
  // Note: any future-dated transactions (> today) are subtracted first so today's balance reflects <= today
  const todayStr = days[days.length - 1];
  let runningEndOfDay = currentBalance;
  for (const [dateStr, delta] of Object.entries(deltasByDate)) {
    if (dateStr > todayStr) {
      runningEndOfDay -= delta;
    }
  }

  const series: Array<{ date: string; balance: number }> = new Array(30);
  let cursorBal = runningEndOfDay;
  for (let i = 29; i >= 0; i--) {
    const d = days[i];
    series[i] = { date: d, balance: Math.round(cursorBal * 100) / 100 };
    cursorBal -= deltasByDate[d] ?? 0;
  }

  const startBal = series[0]?.balance ?? 0;
  const endBal = series[29]?.balance ?? 0;
  let changePct = 0;
  if (Math.abs(startBal) > 0.009) {
    changePct = Math.round(((endBal - startBal) / Math.abs(startBal)) * 1000) / 10;
  } else if (endBal > 0) {
    changePct = 100;
  } else if (endBal < 0) {
    changePct = -100;
  }

  return { series, changePct };
}

export async function createDedupNotification(params: {
  userId: number;
  type: string;
  title: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  entityType?: string;
  entityId?: number;
  dedupKey: string;
}) {
  try {
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, params.userId),
          eq(notifications.dedupKey, params.dedupKey),
        ),
      );
    if (existing.length > 0) return;

    await db.insert(notifications).values({
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      severity: params.severity,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
      dedupKey: params.dedupKey,
    });
  } catch (error) {
    console.error('Notification creation skipped:', error);
  }
}

export async function evaluateUserAlerts(userId: number): Promise<void> {
  try {
    const prefsRows = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    const prefs = prefsRows[0];
    if (!prefs) return;

    const rates = await getCurrencyRateMap();
    const today = todayIsoDate();
    const monthKey = today.slice(0, 7);

    // 1. Account low/high balance alerts
    const userAccounts = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.isArchived, false)));

    for (const acc of userAccounts) {
      const bal = toNumber(acc.currentBalance);
      const sym = rates[acc.currency]?.symbol ?? acc.currency;
      if (prefs.notifyLowBalance && acc.lowBalanceAlert !== null) {
        const threshold = toNumber(acc.lowBalanceAlert);
        if (bal <= threshold) {
          await createDedupNotification({
            userId,
            type: 'low_balance',
            title: `Low balance on ${acc.name}`,
            message: `${acc.name} balance is ${sym}${bal.toFixed(2)}, at or below your ${sym}${threshold.toFixed(2)} alert threshold.`,
            severity: 'warning',
            entityType: 'account',
            entityId: acc.id,
            dedupKey: `low_bal:${acc.id}:${today}`,
          });
        }
      }
      if (prefs.notifyHighBalance && acc.highBalanceAlert !== null) {
        const threshold = toNumber(acc.highBalanceAlert);
        if (bal >= threshold) {
          await createDedupNotification({
            userId,
            type: 'high_balance',
            title: `Balance milestone on ${acc.name}`,
            message: `${acc.name} reached ${sym}${bal.toFixed(2)}, passing your ${sym}${threshold.toFixed(2)} milestone.`,
            severity: 'success',
            entityType: 'account',
            entityId: acc.id,
            dedupKey: `high_bal:${acc.id}:${monthKey}`,
          });
        }
      }
    }

    // 2. Budget near-limit and exceeded alerts
    if (prefs.notifyBudgetNear || prefs.notifyBudgetExceeded) {
      const userBudgets = await db.select().from(budgets).where(eq(budgets.userId, userId));
      const allBudgetCats = userBudgets.length
        ? await db
            .select()
            .from(budgetCategories)
            .where(inArray(budgetCategories.budgetId, userBudgets.map((b) => b.id)))
        : [];
      const userExpenses = await db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, userId), eq(transactions.type, 'expense')));

      for (const b of userBudgets) {
        const catIds = allBudgetCats
          .filter((bc) => bc.budgetId === b.id)
          .map((bc) => bc.categoryId);

        let spent = 0;
        for (const tx of userExpenses) {
          if (tx.date < b.startDate || tx.date > b.endDate) continue;
          if (catIds.length > 0 && (!tx.categoryId || !catIds.includes(tx.categoryId))) continue;
          spent += convertCurrency(toNumber(tx.amount), tx.currency, b.currency, rates);
        }

        const limit = toNumber(b.limitAmount);
        if (limit <= 0) continue;
        const pct = (spent / limit) * 100;
        const sym = rates[b.currency]?.symbol ?? b.currency;

        if (prefs.notifyBudgetExceeded && pct >= 100) {
          await createDedupNotification({
            userId,
            type: 'budget_exceeded',
            title: `Budget exceeded: ${b.name}`,
            message: `Spending of ${sym}${spent.toFixed(2)} exceeded your ${sym}${limit.toFixed(2)} limit (${Math.round(pct)}%).`,
            severity: 'danger',
            entityType: 'budget',
            entityId: b.id,
            dedupKey: `budget_exceeded:${b.id}:${b.startDate}:${b.endDate}`,
          });
        } else if (prefs.notifyBudgetNear && pct >= b.alertThresholdPct) {
          await createDedupNotification({
            userId,
            type: 'budget_near',
            title: `Budget nearing limit: ${b.name}`,
            message: `You have used ${Math.round(pct)}% (${sym}${spent.toFixed(2)} of ${sym}${limit.toFixed(2)}) of your ${b.name} budget.`,
            severity: 'warning',
            entityType: 'budget',
            entityId: b.id,
            dedupKey: `budget_near:${b.id}:${b.startDate}:${b.endDate}`,
          });
        }
      }
    }

    // 3. Upcoming planned payments
    if (prefs.notifyUpcomingPayments) {
      const pending = await db
        .select()
        .from(plannedPayments)
        .where(and(eq(plannedPayments.userId, userId), eq(plannedPayments.status, 'pending')));

      const todayMs = new Date(`${today}T00:00:00Z`).getTime();
      for (const p of pending) {
        if (!p.reminderEnabled) continue;
        const dueMs = new Date(`${p.dueDate}T00:00:00Z`).getTime();
        const diffDays = Math.ceil((dueMs - todayMs) / (1000 * 60 * 60 * 24));
        const sym = rates[p.currency]?.symbol ?? p.currency;
        if (diffDays <= p.reminderDaysBefore) {
          const isOverdue = diffDays < 0;
          await createDedupNotification({
            userId,
            type: 'planned_payment',
            title: isOverdue ? `Overdue payment: ${p.name}` : `Upcoming payment: ${p.name}`,
            message: isOverdue
              ? `${p.name} (${sym}${toNumber(p.amount).toFixed(2)}) was due on ${p.dueDate}.`
              : `${p.name} (${sym}${toNumber(p.amount).toFixed(2)}) is due on ${p.dueDate}.`,
            severity: isOverdue ? 'danger' : 'info',
            entityType: 'planned_payment',
            entityId: p.id,
            dedupKey: `planned:${p.id}:${today}`,
          });
        }
      }
    }
  } catch (error) {
    console.error('Failed to evaluate user alerts:', error);
  }
}

export async function computeBudgetsWithProgress(userId: number, preferredCurrency?: string) {
  const rates = await getCurrencyRateMap();
  const userBudgets = await db
    .select()
    .from(budgets)
    .where(eq(budgets.userId, userId))
    .orderBy(desc(budgets.createdAt));

  if (userBudgets.length === 0) return [];

  const allBudgetCats = await db
    .select()
    .from(budgetCategories)
    .where(inArray(budgetCategories.budgetId, userBudgets.map((b) => b.id)));

  const userCats = await db.select().from(categories).where(eq(categories.userId, userId));
  const catMap = new Map(userCats.map((c) => [c.id, c]));

  const userExpenses = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.type, 'expense')));

  return userBudgets.map((b) => {
    const linkedCatIds = allBudgetCats
      .filter((bc) => bc.budgetId === b.id)
      .map((bc) => bc.categoryId);
    const linkedCategories = linkedCatIds
      .map((id) => catMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    let spent = 0;
    for (const tx of userExpenses) {
      if (tx.date < b.startDate || tx.date > b.endDate) continue;
      if (linkedCatIds.length > 0 && (!tx.categoryId || !linkedCatIds.includes(tx.categoryId))) {
        continue;
      }
      spent += convertCurrency(toNumber(tx.amount), tx.currency, b.currency, rates);
    }

    spent = Math.round(spent * 100) / 100;
    const limitAmount = toNumber(b.limitAmount);
    const remainingAmount = Math.round((limitAmount - spent) * 100) / 100;
    const percentage = limitAmount > 0 ? Math.round((spent / limitAmount) * 1000) / 10 : 0;
    const status =
      percentage >= 100 ? 'exceeded' : percentage >= b.alertThresholdPct ? 'near_limit' : 'on_track';

    const displayCurrency = preferredCurrency || b.currency;
    return {
      ...b,
      limitAmount,
      spentAmount: spent,
      remainingAmount,
      percentage,
      status,
      categories: linkedCategories,
      convertedLimit: convertCurrency(limitAmount, b.currency, displayCurrency, rates),
      convertedSpent: convertCurrency(spent, b.currency, displayCurrency, rates),
    };
  });
}

export async function getUserGoalsWithStats(userId: number) {
  const goals = await db
    .select()
    .from(savingsGoals)
    .where(eq(savingsGoals.userId, userId))
    .orderBy(desc(savingsGoals.createdAt));

  return goals.map((g) => {
    const target = toNumber(g.targetAmount);
    const current = toNumber(g.currentAmount);
    const remaining = Math.max(0, Math.round((target - current) * 100) / 100);
    const percentage = target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0;
    return {
      ...g,
      targetAmount: target,
      initialAmount: toNumber(g.initialAmount),
      currentAmount: current,
      remainingAmount: remaining,
      percentage,
    };
  });
}
