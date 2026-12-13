import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  Plus,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate, monthStartDateInput, todayDateInput } from '../../lib/format.ts';
import type {
  AccountItem,
  AppRoute,
  BudgetItem,
  NotificationItem,
  PlannedPaymentItem,
  SavingsGoalItem,
  TransactionItem,
} from '../../types/finance.ts';
import {
  BalanceAreaChart,
  CategoryDonutChart,
  IncomeExpenseBarChart,
} from '../charts/FinanceCharts.tsx';
import { AnimatedCurrency, TiltCard } from '../ui/MotionPrimitives.tsx';

interface DashboardData {
  currency: string;
  dateRange: { startDate: string; endDate: string };
  summary: {
    totalAvailableBalance: number;
    physicalWalletCash: number;
    bankAccountBalances: number;
    totalIncome: number;
    totalExpenses: number;
    monthlySavings: number;
    savingsRatePct: number;
  };
  accounts: AccountItem[];
  balance30Day: { series: Array<{ date: string; balance: number }>; changePct: number };
  incomeVsExpenseSeries: Array<{ date: string; income: number; expense: number }>;
  expenseByCategory: Array<{ name: string; amount: number; color: string }>;
  recentTransactions: TransactionItem[];
  budgets: BudgetItem[];
  savingsGoals: SavingsGoalItem[];
  upcomingPlannedPayments: PlannedPaymentItem[];
  alerts: NotificationItem[];
}

export const DashboardView: React.FC<{
  refreshKey: number;
  onNavigate: (route: AppRoute) => void;
  onQuickAdd: (type?: 'income' | 'expense') => void;
}> = ({ refreshKey, onNavigate, onQuickAdd }) => {
  const { user, preferences } = useAuth();
  const [startDate, setStartDate] = useState(monthStartDateInput());
  const [endDate, setEndDate] = useState(todayDateInput());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const resp = await authFetch(
        `/api/dashboard?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
      );
      if (!resp.ok) {
        const d = await resp.json();
        setError(d.error || 'Could not load dashboard.');
      } else {
        setData(await resp.json());
      }
    } catch {
      setError('Unable to reach server.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshKey]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  const currency = data?.currency || preferences?.preferredCurrency || 'INR';
  const s = data?.summary || {
    totalAvailableBalance: 0,
    physicalWalletCash: 0,
    bankAccountBalances: 0,
    totalIncome: 0,
    totalExpenses: 0,
    monthlySavings: 0,
    savingsRatePct: 0,
  };

  const verifyEmailAction = async () => {
    const resp = await authFetch('/api/auth/resend-verification', { method: 'POST' });
    if (resp.ok) {
      const d = await resp.json();
      if (d.previewToken) {
        await authFetch('/api/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token: d.previewToken }),
        });
        loadDashboard();
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Verification Reminder Banner (if unverified password account) */}
      {user && !user.emailVerified && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-amber-900">
            Verify your email address ({user.email}) to secure account recovery.
          </div>
          <button
            type="button"
            onClick={verifyEmailAction}
            className="px-3.5 py-1.5 text-xs font-semibold text-amber-950 bg-amber-200/80 rounded-lg hover:bg-amber-300 cursor-pointer"
          >
            Verify Email Now
          </button>
        </div>
      )}

      {/* Header & Date Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#15803D]">Financial Overview</p>
          <h2 className="font-display text-2xl font-bold text-[#0F172A] mt-0.5">
            Welcome back, {user?.displayName || 'Planner'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <span className="text-xs text-slate-500">Period</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="text-xs font-mono-num text-[#0F172A] focus:outline-none"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="text-xs font-mono-num text-[#0F172A] focus:outline-none"
          />
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <TiltCard maxTilt={4} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Available Balance</span>
            <Wallet className="w-4 h-4 text-[#0F172A]" />
          </div>
          <AnimatedCurrency
            value={s.totalAvailableBalance}
            formatter={(v) => formatMoney(v, currency)}
            className="block font-mono-num text-2xl font-bold text-[#0F172A] mt-2"
          />
          <p className="text-xs text-slate-500 mt-1">
            Cash {formatMoney(s.physicalWalletCash, currency, true)} · Banks{' '}
            {formatMoney(s.bankAccountBalances, currency, true)}
          </p>
        </TiltCard>

        <TiltCard maxTilt={4} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Period Income</span>
            <TrendingUp className="w-4 h-4 text-[#10B981]" />
          </div>
          <AnimatedCurrency
            value={s.totalIncome}
            formatter={(v) => formatMoney(v, currency)}
            className="block font-mono-num text-2xl font-bold text-[#10B981] mt-2"
          />
          <p className="text-xs text-slate-500 mt-1">Excludes internal transfers</p>
        </TiltCard>

        <TiltCard maxTilt={4} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Period Expenses</span>
            <Banknote className="w-4 h-4 text-[#4F46E5]" />
          </div>
          <AnimatedCurrency
            value={s.totalExpenses}
            formatter={(v) => formatMoney(v, currency)}
            className="block font-mono-num text-2xl font-bold text-[#0F172A] mt-2"
          />
          <p className="text-xs text-slate-500 mt-1">
            {data?.expenseByCategory.length || 0} active spending categories
          </p>
        </TiltCard>

        <TiltCard maxTilt={4} className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Net Monthly Savings</span>
            <Building2 className="w-4 h-4 text-[#10B981]" />
          </div>
          <AnimatedCurrency
            value={s.monthlySavings}
            formatter={(v) => formatMoney(v, currency)}
            className={`block font-mono-num text-2xl font-bold mt-2 ${
              s.monthlySavings >= 0 ? 'text-[#10B981]' : 'text-red-600'
            }`}
          />
          <p className="text-xs text-slate-500 mt-1 font-mono-num">
            {s.savingsRatePct}% savings rate
          </p>
        </TiltCard>
      </div>

      {/* Empty Workspace Prompt if No Accounts */}
      {data && data.accounts.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Add your first wallet or bank account to start tracking
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Create a physical cash wallet or bank account so your transactions and balances stay
              synchronized automatically.
            </p>
          </div>
          <button
            onClick={() => onNavigate('accounts')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Account</span>
          </button>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                30-Day Account Balance
              </h3>
              <p className="text-xs text-slate-500">
                Combined cash &amp; bank liquidity in {currency}
              </p>
            </div>
            <span
              className={`font-mono-num text-xs font-semibold ${
                (data?.balance30Day.changePct || 0) >= 0 ? 'text-[#16A34A]' : 'text-red-600'
              }`}
            >
              {(data?.balance30Day.changePct || 0) >= 0 ? '+' : ''}
              {data?.balance30Day.changePct ?? 0}% (30d)
            </span>
          </div>
          <BalanceAreaChart data={data?.balance30Day.series || []} currency={currency} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Income vs. Expenses
            </h3>
            <p className="text-xs text-slate-500">Daily cash-flow activity for selected dates</p>
          </div>
          <IncomeExpenseBarChart
            data={(data?.incomeVsExpenseSeries || []).slice(-10).map((d) => ({
              label: d.date.slice(5),
              income: d.income,
              expense: d.expense,
            }))}
            currency={currency}
          />
        </div>
      </div>

      {/* Category Breakdown + Accounts Summary */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Expense Category Breakdown
            </h3>
            <button
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              View expenses
            </button>
          </div>
          <CategoryDonutChart data={data?.expenseByCategory || []} currency={currency} />
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Accounts &amp; Cash Wallets
            </h3>
            <button
              onClick={() => onNavigate('accounts')}
              className="text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              Manage accounts
            </button>
          </div>

          {data && data.accounts.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {data.accounts.map((acc) => (
                <div key={acc.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">{acc.name}</p>
                    <p className="text-xs text-slate-500 capitalize">
                      {acc.type === 'wallet' ? 'Physical Wallet' : acc.type} · {acc.currency}
                    </p>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {formatMoney(acc.currentBalance, acc.currency)}
                    </p>
                    {acc.currency !== currency && acc.convertedBalance !== undefined && (
                      <p className="text-[11px] text-slate-400">
                        ≈ {formatMoney(acc.convertedBalance, currency)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">No accounts created yet.</p>
          )}
        </div>
      </div>

      {/* Budgets, Savings Goals, Planned Payments & Alerts */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Budgets */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Budget Progress</h3>
            <button
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              All budgets
            </button>
          </div>

          {data && data.budgets.length > 0 ? (
            <div className="space-y-4">
              {data.budgets.slice(0, 4).map((b) => (
                <div key={b.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0F172A] truncate">{b.name}</span>
                    <span className="font-mono-num text-slate-600">
                      {formatMoney(b.spentAmount, b.currency, true)} /{' '}
                      {formatMoney(b.limitAmount, b.currency, true)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, b.percentage)}%` }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      className={`h-full rounded-full ${
                        b.status === 'exceeded'
                          ? 'bg-red-600'
                          : b.status === 'near_limit'
                            ? 'bg-amber-500'
                            : 'bg-[#10B981]'
                      }`}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>
                      {b.status === 'exceeded'
                        ? 'Exceeded'
                        : b.status === 'near_limit'
                          ? 'Near limit'
                          : 'On track'}
                    </span>
                    <span className="font-mono-num">{b.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-slate-400">No active budgets yet.</p>
              <button
                onClick={() => onNavigate('budgets')}
                className="text-xs font-semibold text-[#0F172A] hover:underline cursor-pointer"
              >
                Create a budget
              </button>
            </div>
          )}
        </div>

        {/* Savings Goals */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Savings Goals</h3>
            <button
              onClick={() => onNavigate('goals')}
              className="text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              View goals
            </button>
          </div>

          {data && data.savingsGoals.length > 0 ? (
            <div className="space-y-4">
              {data.savingsGoals.slice(0, 4).map((g) => (
                <div key={g.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#0F172A] flex items-center gap-1.5 truncate">
                      <Target className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                      <span className="truncate">{g.name}</span>
                    </span>
                    <span className="font-mono-num text-slate-600">{g.percentage}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, g.percentage)}%` }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full bg-[#10B981] rounded-full"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono-num">
                    {formatMoney(g.currentAmount, g.currency)} saved of{' '}
                    {formatMoney(g.targetAmount, g.currency)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <p className="text-xs text-slate-400">No savings goals created yet.</p>
              <button
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-[#0F172A] hover:underline cursor-pointer"
              >
                Set a savings goal
              </button>
            </div>
          )}
        </div>

        {/* Planned Payments & Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Upcoming &amp; Alerts
            </h3>
            <button
              onClick={() => onNavigate('planned')}
              className="text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              Planned bills
            </button>
          </div>

          <div className="space-y-3">
            {data?.alerts.slice(0, 2).map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-0.5"
              >
                <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{alert.title}</span>
                </div>
                <p className="text-slate-600 line-clamp-2">{alert.message}</p>
              </div>
            ))}

            {data?.upcomingPlannedPayments.slice(0, 3).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#0F172A] truncate flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </p>
                  <p className="text-slate-500">Due {formatShortDate(p.dueDate)}</p>
                </div>
                <span className="font-mono-num font-semibold text-[#0F172A] shrink-0 ml-2">
                  {formatMoney(p.amount, p.currency)}
                </span>
              </div>
            ))}

            {(!data?.alerts.length && !data?.upcomingPlannedPayments.length) && (
              <div className="py-6 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                <span>No urgent alerts or overdue payments.</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Recent Ledger Entries
          </h3>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onQuickAdd('expense')}
              className="text-xs font-semibold text-[#0F172A] hover:underline cursor-pointer"
            >
              + Add Entry
            </button>
            <button
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#0F172A] cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {data && data.recentTransactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-6">Title</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Account</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-6 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 font-medium text-[#0F172A]">{tx.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{tx.categoryName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">{tx.accountName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 font-mono-num">
                      {formatShortDate(tx.date)}
                    </td>
                    <td
                      className={`py-3 px-6 text-right font-mono-num font-semibold ${
                        tx.signedDelta >= 0 ? 'text-[#16A34A]' : 'text-[#0F172A]'
                      }`}
                    >
                      {tx.signedDelta >= 0 ? '+' : '-'}
                      {formatMoney(Math.abs(tx.amount), tx.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-slate-400">
            No transactions recorded yet. Use Quick Add to record your first income or expense.
          </div>
        )}
      </div>
    </div>
  );
};
