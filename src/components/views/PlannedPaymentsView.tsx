import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate, todayDateInput } from '../../lib/format.ts';
import type { AccountItem, CategoryItem, PlannedPaymentItem } from '../../types/finance.ts';

export const PlannedPaymentsView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const { preferences } = useAuth();
  const [payments, setPayments] = useState<PlannedPaymentItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState<number>(0);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [notes, setNotes] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderDaysBefore, setReminderDaysBefore] = useState('3');
  const [error, setError] = useState('');
  const [payingId, setPayingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    const [pResp, aResp, cResp] = await Promise.all([
      authFetch('/api/planned-payments'),
      authFetch('/api/accounts'),
      authFetch('/api/categories'),
    ]);
    if (pResp.ok) setPayments((await pResp.json()).plannedPayments || []);
    if (aResp.ok) {
      const accs: AccountItem[] = (await aResp.json()).accounts || [];
      setAccounts(accs);
      if (accs.length > 0) setAccountId((prev) => prev || accs[0].id);
    }
    if (cResp.ok) {
      const cats: CategoryItem[] = (await cResp.json()).categories || [];
      const expCats = cats.filter((c) => c.type === 'expense');
      setCategories(expCats);
      if (expCats.length > 0) setCategoryId((prev) => prev || expCats[0].id);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const acc = accounts.find((a) => a.id === accountId);
    const cat = categories.find((c) => c.id === categoryId);
    const resp = await authFetch('/api/planned-payments', {
      method: 'POST',
      body: JSON.stringify({
        name,
        amount: Number(amount),
        currency: acc?.currency || preferences?.baseCurrency || 'INR',
        accountId,
        categoryId: categoryId || null,
        categoryName: cat?.name || 'Utilities & Bills',
        dueDate,
        notes,
        reminderEnabled,
        reminderDaysBefore: Number(reminderDaysBefore) || 3,
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Unable to schedule payment.');
      return;
    }
    setModalOpen(false);
    setName('');
    setAmount('');
    setNotes('');
    await loadData();
    onChanged();
  };

  const handleMarkPaid = async (id: number) => {
    setPayingId(id);
    setError('');
    try {
      const resp = await authFetch(`/api/planned-payments/${id}/pay`, { method: 'POST' });
      const d = await resp.json();
      if (!resp.ok) {
        setError(d.error || 'Could not settle payment.');
      } else {
        await loadData();
        onChanged();
      }
    } finally {
      setPayingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/planned-payments/${id}`, { method: 'DELETE' });
    await loadData();
    onChanged();
  };

  const pendingList = payments.filter((p) => p.status === 'pending');
  const paidList = payments.filter((p) => p.status === 'paid');
  const today = todayDateInput();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Planned Payments</h2>
          <p className="text-sm text-slate-500">
            Schedule upcoming bills. Marking a payment as paid logs the expense once and updates the
            selected account balance.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Payment</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Pending Payments */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Upcoming &amp; Due
          </h3>
          <span className="font-mono-num text-xs text-slate-500">{pendingList.length} pending</span>
        </div>

        {pendingList.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No upcoming planned payments scheduled.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingList.map((p) => {
              const isOverdue = p.dueDate < today;
              return (
                <div
                  key={p.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CalendarClock
                        className={`w-4 h-4 ${isOverdue ? 'text-red-600' : 'text-slate-400'}`}
                      />
                      <span className="font-medium text-sm text-[#0F172A]">{p.name}</span>
                      {isOverdue && (
                        <span className="text-xs font-semibold text-red-600">· Overdue</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Due {formatShortDate(p.dueDate)} · {p.categoryName} · {p.accountName}
                      {p.notes ? ` · ${p.notes}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
                      {formatMoney(p.amount, p.currency)}
                    </span>
                    <button
                      type="button"
                      disabled={payingId === p.id}
                      onClick={() => handleMarkPaid(p.id)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#16A34A] rounded-lg hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      {payingId === p.id ? 'Processing...' : 'Mark as Paid'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      aria-label="Delete planned payment"
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Paid History */}
      {paidList.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">Settled Bills</h3>
            <span className="font-mono-num text-xs text-slate-500">{paidList.length} paid</span>
          </div>
          <div className="divide-y divide-slate-100">
            {paidList.map((p) => (
              <div key={p.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                  <div>
                    <p className="text-sm font-medium text-[#0F172A]">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      Due {formatShortDate(p.dueDate)} · Paid via {p.accountName}
                    </p>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-semibold text-slate-600">
                  {formatMoney(p.amount, p.currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Schedule Planned Payment
            </h3>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Monthly Apartment Rent"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account</label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminderEnabled}
                    onChange={(e) => setReminderEnabled(e.target.checked)}
                  />
                  <span>Remind before due date</span>
                </label>
                {reminderEnabled && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={reminderDaysBefore}
                      onChange={(e) => setReminderDaysBefore(e.target.value)}
                      className="w-14 px-2 py-1 text-xs font-mono-num border border-slate-200 rounded"
                    />
                    <span>days prior</span>
                  </div>
                )}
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
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
