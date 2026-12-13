import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate, monthStartDateInput, todayDateInput } from '../../lib/format.ts';
import type { BudgetItem, CategoryItem } from '../../types/finance.ts';
import { TiltCard } from '../ui/MotionPrimitives.tsx';

function monthEndDateInput(): string {
  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return last.toISOString().slice(0, 10);
}

export const BudgetsView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const { preferences, currencies } = useAuth();
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [periodType, setPeriodType] = useState<'weekly' | 'monthly' | 'custom'>('monthly');
  const [startDate, setStartDate] = useState(monthStartDateInput());
  const [endDate, setEndDate] = useState(monthEndDateInput());
  const [limitAmount, setLimitAmount] = useState('');
  const [currency, setCurrency] = useState(preferences?.baseCurrency || 'INR');
  const [alertThresholdPct, setAlertThresholdPct] = useState('80');
  const [selectedCats, setSelectedCats] = useState<number[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    const [bResp, cResp] = await Promise.all([
      authFetch('/api/budgets'),
      authFetch('/api/categories'),
    ]);
    if (bResp.ok) setBudgets((await bResp.json()).budgets || []);
    if (cResp.ok) {
      const allCats: CategoryItem[] = (await cResp.json()).categories || [];
      setCategories(allCats.filter((c) => c.type === 'expense'));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handlePeriodChange = (p: 'weekly' | 'monthly' | 'custom') => {
    setPeriodType(p);
    const today = new Date();
    if (p === 'weekly') {
      const start = new Date(today);
      start.setDate(today.getDate() - today.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      setStartDate(start.toISOString().slice(0, 10));
      setEndDate(end.toISOString().slice(0, 10));
    } else if (p === 'monthly') {
      setStartDate(monthStartDateInput());
      setEndDate(monthEndDateInput());
    } else {
      setStartDate(todayDateInput());
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const resp = await authFetch('/api/budgets', {
      method: 'POST',
      body: JSON.stringify({
        name,
        periodType,
        startDate,
        endDate,
        limitAmount: Number(limitAmount),
        currency,
        alertThresholdPct: Number(alertThresholdPct) || 80,
        categoryIds: selectedCats,
        notes,
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Could not create budget.');
      return;
    }
    setModalOpen(false);
    setName('');
    setLimitAmount('');
    setSelectedCats([]);
    setNotes('');
    await loadData();
    onChanged();
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/budgets/${id}`, { method: 'DELETE' });
    await loadData();
    onChanged();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Budget Management</h2>
          <p className="text-sm text-slate-500">
            Track weekly, monthly, or custom date-range spending limits computed directly from your
            actual expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Budget</span>
        </button>
      </div>

      {budgets.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            No budgets created yet
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Create category-specific or overall spending budgets to receive alerts before overspending.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Budget</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {budgets.map((b) => (
            <TiltCard key={b.id} maxTilt={3.5} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 capitalize">
                    {b.periodType} · {formatShortDate(b.startDate)} – {formatShortDate(b.endDate)}
                  </p>
                  <h3 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">{b.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(b.id)}
                  aria-label={`Delete ${b.name}`}
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
                    {formatMoney(b.spentAmount, b.currency)}
                  </span>
                  <span className="font-mono-num text-xs text-slate-500">
                    of {formatMoney(b.limitAmount, b.currency)}
                  </span>
                </div>

                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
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

                <div className="flex items-center justify-between text-xs pt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      b.status === 'exceeded'
                        ? 'text-red-600'
                        : b.status === 'near_limit'
                          ? 'text-amber-700'
                          : 'text-[#15803D]'
                    }`}
                  >
                    {b.status === 'on_track' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {b.status === 'exceeded'
                        ? 'Budget exceeded'
                        : b.status === 'near_limit'
                          ? `Near limit (${b.alertThresholdPct}%+)`
                          : 'Within budget'}
                    </span>
                  </span>
                  <span className="font-mono-num text-slate-600">
                    {b.remainingAmount >= 0
                      ? `${formatMoney(b.remainingAmount, b.currency)} left`
                      : `${formatMoney(Math.abs(b.remainingAmount), b.currency)} over`}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                {b.categories.length > 0
                  ? `Categories: ${b.categories.map((c) => c.name).join(' · ')}`
                  : 'Scope: All expense categories'}
              </div>
            </TiltCard>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 my-8">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">Create Budget</h3>
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Budget Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Monthly Household Essentials"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['weekly', 'monthly', 'custom'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handlePeriodChange(p)}
                    className={`py-2 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                      periodType === p
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Limit Amount</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={limitAmount}
                    onChange={(e) => setLimitAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {(currencies.length > 0 ? currencies : [{ code: 'INR' }, { code: 'USD' }]).map(
                      (c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Included Categories (leave unselected for all expenses)
                </label>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border border-slate-200 rounded-lg">
                  {categories.map((c) => {
                    const active = selectedCats.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setSelectedCats((prev) =>
                            active ? prev.filter((id) => id !== c.id) : [...prev, c.id],
                          )
                        }
                        className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                          active
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Near-limit alert threshold (%)
                </label>
                <input
                  type="number"
                  min="10"
                  max="99"
                  value={alertThresholdPct}
                  onChange={(e) => setAlertThresholdPct(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
                >
                  Save Budget
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
