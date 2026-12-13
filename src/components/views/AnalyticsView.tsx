import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatMonthLabel } from '../../lib/format.ts';
import { CategoryDonutChart, IncomeExpenseBarChart } from '../charts/FinanceCharts.tsx';

interface AnalyticsPayload {
  currency: string;
  monthlySeries: Array<{
    month: string;
    income: number;
    expense: number;
    savings: number;
    savingsRate: number;
  }>;
  currentMonth: {
    month: string;
    income: number;
    expense: number;
    savings: number;
    savingsRatePct: number;
  };
  yearlySummary: {
    year: string;
    totalIncome: number;
    totalExpense: number;
    netSavings: number;
  };
  topCategories: Array<{ name: string; amount: number; count: number; color: string }>;
  insights: Array<{
    id: string;
    severity: 'info' | 'success' | 'warning' | 'danger';
    title: string;
    description: string;
  }>;
}

export const AnalyticsView: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/analytics');
      if (resp.ok) setData(await resp.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshKey]);

  if (loading && !data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  const currency = data?.currency || 'INR';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#0F172A]">
          Financial Analysis &amp; Insights
        </h2>
        <p className="text-sm text-slate-500">
          Every summary and alert below is derived strictly from your recorded transactions,
          budgets, and goals.
        </p>
      </div>

      {/* Yearly & Monthly Summaries */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">This Month Savings Rate</p>
          <p
            className={`font-mono-num text-2xl font-bold mt-2 ${
              (data?.currentMonth.savingsRatePct || 0) >= 20
                ? 'text-[#16A34A]'
                : (data?.currentMonth.savingsRatePct || 0) < 0
                  ? 'text-red-600'
                  : 'text-[#0F172A]'
            }`}
          >
            {data?.currentMonth.savingsRatePct ?? 0}%
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-num">
            Net {formatMoney(data?.currentMonth.savings ?? 0, currency)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">{data?.yearlySummary.year} Total Income</p>
          <p className="font-mono-num text-2xl font-bold text-[#16A34A] mt-2">
            {formatMoney(data?.yearlySummary.totalIncome ?? 0, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Year-to-date recorded inflows</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">{data?.yearlySummary.year} Total Expenses</p>
          <p className="font-mono-num text-2xl font-bold text-[#0F172A] mt-2">
            {formatMoney(data?.yearlySummary.totalExpense ?? 0, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Year-to-date outflows</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">{data?.yearlySummary.year} Net Retained</p>
          <p
            className={`font-mono-num text-2xl font-bold mt-2 ${
              (data?.yearlySummary.netSavings ?? 0) >= 0 ? 'text-[#16A34A]' : 'text-red-600'
            }`}
          >
            {formatMoney(data?.yearlySummary.netSavings ?? 0, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Annual income minus expenses</p>
        </div>
      </div>

      {/* Factual Insights */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#0F172A]">
          Observed Patterns &amp; Warnings
        </h3>
        {data && data.insights.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-4">
            {data.insights.map((ins) => {
              const Icon =
                ins.severity === 'danger'
                  ? ShieldAlert
                  : ins.severity === 'warning'
                    ? AlertTriangle
                    : ins.severity === 'success'
                      ? CheckCircle2
                      : Info;
              const iconColor =
                ins.severity === 'danger'
                  ? 'text-red-600'
                  : ins.severity === 'warning'
                    ? 'text-amber-600'
                    : ins.severity === 'success'
                      ? 'text-[#16A34A]'
                      : 'text-[#0F172A]';
              return (
                <div
                  key={ins.id}
                  className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-semibold text-sm text-[#0F172A]">
                    <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                    <span>{ins.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{ins.description}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Record income, expenses, or budgets to generate factual cash-flow insights.
          </p>
        )}
      </div>

      {/* Monthly Trend + Top Categories */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Monthly Income vs. Expenses
          </h3>
          <IncomeExpenseBarChart
            data={(data?.monthlySeries || []).slice(-12).map((m) => ({
              label: formatMonthLabel(m.month),
              income: m.income,
              expense: m.expense,
            }))}
            currency={currency}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Highest Spending Categories
          </h3>
          <CategoryDonutChart data={data?.topCategories || []} currency={currency} />
        </div>
      </div>
    </div>
  );
};
