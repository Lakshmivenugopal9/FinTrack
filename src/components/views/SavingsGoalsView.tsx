import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate, todayDateInput } from '../../lib/format.ts';
import type { AccountItem, SavingsGoalItem } from '../../types/finance.ts';
import { TiltCard } from '../ui/MotionPrimitives.tsx';

export const SavingsGoalsView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const { preferences, currencies } = useAuth();
  const [goals, setGoals] = useState<SavingsGoalItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [contribTarget, setContribTarget] = useState<SavingsGoalItem | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [initialAmount, setInitialAmount] = useState('0');
  const [currency, setCurrency] = useState(preferences?.baseCurrency || 'INR');
  const [targetDate, setTargetDate] = useState(todayDateInput());
  const [notes, setNotes] = useState('');

  // Contribution form
  const [contribAccountId, setContribAccountId] = useState<number>(0);
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(todayDateInput());
  const [contribNotes, setContribNotes] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    const [gResp, aResp] = await Promise.all([
      authFetch('/api/savings-goals'),
      authFetch('/api/accounts'),
    ]);
    if (gResp.ok) setGoals((await gResp.json()).goals || []);
    if (aResp.ok) {
      const list: AccountItem[] = (await aResp.json()).accounts || [];
      setAccounts(list);
      if (list.length > 0) setContribAccountId((prev) => prev || list[0].id);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const resp = await authFetch('/api/savings-goals', {
      method: 'POST',
      body: JSON.stringify({
        name,
        purpose,
        targetAmount: Number(targetAmount),
        initialAmount: Number(initialAmount) || 0,
        currency,
        targetDate,
        notes,
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Unable to create savings goal.');
      return;
    }
    setCreateOpen(false);
    setName('');
    setPurpose('');
    setTargetAmount('');
    setInitialAmount('0');
    setNotes('');
    await loadData();
    onChanged();
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribTarget) return;
    setError('');
    const resp = await authFetch(`/api/savings-goals/${contribTarget.id}/contribute`, {
      method: 'POST',
      body: JSON.stringify({
        accountId: contribAccountId,
        amount: Number(contribAmount),
        date: contribDate,
        notes: contribNotes,
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Contribution failed.');
      return;
    }
    setContribTarget(null);
    setContribAmount('');
    setContribNotes('');
    await loadData();
    onChanged();
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/savings-goals/${id}`, { method: 'DELETE' });
    await loadData();
    onChanged();
  };

  const activeGoals = goals.filter((g) => g.status === 'active');
  const completedGoals = goals.filter((g) => g.status === 'completed');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Savings Goals</h2>
          <p className="text-sm text-slate-500">
            Allocate money from any account toward dedicated milestones without double-counting as
            an expense.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Savings Goal</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {goals.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Target className="w-8 h-8 text-[#16A34A] mx-auto" />
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            No savings goals yet
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Start with an emergency reserve, education fund, or planned purchase target.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Goal</span>
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {activeGoals.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-500">Active Goals</h3>
              <div className="grid md:grid-cols-2 gap-5">
                {activeGoals.map((g) => (
                  <TiltCard
                    key={g.id}
                    maxTilt={3.5}
                    className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          Target {formatShortDate(g.targetDate)}
                          {g.purpose ? ` · ${g.purpose}` : ''}
                        </p>
                        <h4 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">
                          {g.name}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(g.id)}
                        aria-label={`Delete ${g.name}`}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between">
                        <span className="font-mono-num text-2xl font-bold text-[#0F172A]">
                          {formatMoney(g.currentAmount, g.currency)}
                        </span>
                        <span className="font-mono-num text-xs text-slate-500">
                          Goal {formatMoney(g.targetAmount, g.currency)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, g.percentage)}%` }}
                          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full bg-[#10B981] rounded-full"
                        />
                      </div>
                      <div className="flex justify-between text-xs text-slate-600 font-mono-num">
                        <span>{g.percentage}% funded</span>
                        <span>{formatMoney(g.remainingAmount, g.currency)} remaining</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        {g.contributions?.length || 0} contributions
                      </span>
                      <button
                        type="button"
                        onClick={() => setContribTarget(g)}
                        className="px-4 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-emerald-700 cursor-pointer"
                      >
                        Add Contribution
                      </button>
                    </div>
                  </TiltCard>
                ))}
              </div>
            </div>
          )}

          {completedGoals.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-display text-sm font-semibold text-[#15803D]">Completed Goals</h3>
              <div className="grid md:grid-cols-2 gap-5">
                {completedGoals.map((g) => (
                  <div
                    key={g.id}
                    className="bg-white border border-emerald-200 rounded-xl p-6 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
                        <h4 className="font-display text-base font-bold text-[#0F172A]">
                          {g.name}
                        </h4>
                      </div>
                      <span className="font-mono-num text-sm font-semibold text-[#16A34A]">
                        100% · {formatMoney(g.currentAmount, g.currency)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {g.purpose || 'Target achieved'} · {g.contributions?.length || 0}{' '}
                      contributions
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Goal Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">New Savings Goal</h3>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Goal Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 6-Month Emergency Reserve"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Purpose</label>
                <input
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Medical & income safety net"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Amount
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Initial Saved
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={initialAmount}
                    onChange={(e) => setInitialAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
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
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Target Date</label>
                  <input
                    type="date"
                    required
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
                >
                  Create Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contribution Modal */}
      {contribTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Contribute to {contribTarget.name}
            </h3>
            <p className="text-xs text-slate-600">
              Funds are deducted from the selected account and allocated to this goal without
              inflating your expense totals.
            </p>
            <form onSubmit={handleContribute} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Funding Account
                </label>
                <select
                  value={contribAccountId}
                  onChange={(e) => setContribAccountId(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatMoney(a.currentBalance, a.currency)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={contribDate}
                    onChange={(e) => setContribDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={contribNotes}
                  onChange={(e) => setContribNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setContribTarget(null)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#16A34A] rounded-lg cursor-pointer"
                >
                  Confirm Contribution
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
