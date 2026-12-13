import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit2, Pause, Play, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate } from '../../lib/format.ts';
import type { AccountItem, CategoryItem, RecurringItem, TransactionItem } from '../../types/finance.ts';

interface TransactionsViewProps {
  mode: 'income' | 'expense';
  refreshKey: number;
  onAddNew: (type: 'income' | 'expense') => void;
  onEdit: (tx: TransactionItem) => void;
  onChanged: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  mode,
  refreshKey,
  onAddNew,
  onEdit,
  onChanged,
}) => {
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [recurring, setRecurring] = useState<RecurringItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(mode === 'income' ? '#16A34A' : '#0F172A');
  const [deleteTarget, setDeleteTarget] = useState<TransactionItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: mode });
      if (accountId) qs.set('accountId', accountId);
      if (categoryId) qs.set('categoryId', categoryId);
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (search) qs.set('search', search);

      const [txResp, accResp, catResp, recResp] = await Promise.all([
        authFetch(`/api/transactions?${qs.toString()}`),
        authFetch('/api/accounts'),
        authFetch('/api/categories'),
        authFetch('/api/recurring'),
      ]);

      if (txResp.ok) setTransactions((await txResp.json()).transactions || []);
      if (accResp.ok) setAccounts((await accResp.json()).accounts || []);
      if (catResp.ok) setCategories((await catResp.json()).categories || []);
      if (recResp.ok) {
        const allRec: RecurringItem[] = (await recResp.json()).recurring || [];
        setRecurring(allRec.filter((r) => r.type === mode));
      }
    } finally {
      setLoading(false);
    }
  }, [mode, accountId, categoryId, startDate, endDate, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const modeCategories = useMemo(
    () => categories.filter((c) => c.type === mode),
    [categories, mode],
  );

  const categoryBreakdown = useMemo(() => {
    const map: Record<string, { name: string; total: number; count: number; color: string }> = {};
    for (const tx of transactions) {
      const key = tx.categoryName || 'General';
      if (!map[key]) map[key] = { name: key, total: 0, count: 0, color: tx.color || '#0F172A' };
      map[key].total += tx.amount;
      map[key].count += 1;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [transactions]);

  const totalCategoryAmount = categoryBreakdown.reduce((s, c) => s + c.total, 0);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const resp = await authFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName.trim(), type: mode, color: newCatColor }),
    });
    if (resp.ok) {
      setNewCatName('');
      await loadData();
    }
  };

  const handleDeleteTx = async () => {
    if (!deleteTarget) return;
    const resp = await authFetch(`/api/transactions/${deleteTarget.id}`, { method: 'DELETE' });
    if (resp.ok) {
      setDeleteTarget(null);
      await loadData();
      onChanged();
    }
  };

  const toggleRecurring = async (item: RecurringItem) => {
    await authFetch(`/api/recurring/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    await loadData();
  };

  const deleteRecurring = async (id: number) => {
    await authFetch(`/api/recurring/${id}`, { method: 'DELETE' });
    await loadData();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            {mode === 'income' ? 'Income Tracking' : 'Expense Tracking'}
          </h2>
          <p className="text-sm text-slate-500">
            {mode === 'income'
              ? 'Manage salary, wages, freelance payouts, gifts, and recurring income.'
              : 'Monitor spending by category, merchant, payment method, and custom labels.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAddNew(mode)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{mode === 'income' ? 'Record Income' : 'Record Expense'}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, payer, notes..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
        </div>

        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
        >
          <option value="">All Categories</option>
          {modeCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Start date"
          className="px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg"
        />

        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          aria-label="End date"
          className="px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg"
        />
      </div>

      {/* Category Analysis & Custom Category Creator */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            {mode === 'income' ? 'Income by Category' : 'Category-Wise Spending Analysis'}
          </h3>
          {categoryBreakdown.length > 0 ? (
            <div className="space-y-3">
              {categoryBreakdown.map((cat) => {
                const pct =
                  totalCategoryAmount > 0 ? Math.round((cat.total / totalCategoryAmount) * 100) : 0;
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#0F172A]">
                        {cat.name} · {cat.count} {cat.count === 1 ? 'entry' : 'entries'}
                      </span>
                      <span className="font-mono-num text-slate-600">
                        {pct}% · {cat.total.toFixed(2)}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: cat.color || '#0F172A' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4">
              No {mode} entries match the current filters.
            </p>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Add Custom Category
          </h3>
          <form onSubmit={handleCreateCategory} className="space-y-3">
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Consulting or Pet Care"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-9 w-14 border border-slate-200 rounded-lg p-1 cursor-pointer"
              />
              <button
                type="submit"
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Create Category
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            {mode === 'income' ? 'Income Ledger' : 'Expense Ledger'}
          </h3>
          <span className="font-mono-num text-xs text-slate-500">
            {transactions.length} records
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading records...</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm text-slate-500">No {mode} records yet.</p>
            <button
              type="button"
              onClick={() => onAddNew(mode)}
              className="text-xs font-semibold text-[#0F172A] hover:underline cursor-pointer"
            >
              Add your first {mode} entry
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                  <th className="py-2.5 px-6">Title</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Account &amp; Method</th>
                  <th className="py-2.5 px-4">{mode === 'income' ? 'Payer' : 'Merchant'}</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <p className="font-medium text-[#0F172A]">{tx.name}</p>
                      {(tx.labels?.length || tx.notes) && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {tx.labels?.map((l) => l.name).join(' · ')}
                          {tx.labels?.length && tx.notes ? ' · ' : ''}
                          {tx.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{tx.categoryName}</td>
                    <td className="py-3 px-4 text-xs text-slate-500">
                      {tx.accountName} · {tx.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{tx.counterparty || '—'}</td>
                    <td className="py-3 px-4 text-xs font-mono-num text-slate-500">
                      {formatShortDate(tx.date)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num font-semibold ${
                        mode === 'income' ? 'text-[#16A34A]' : 'text-[#0F172A]'
                      }`}
                    >
                      {mode === 'income' ? '+' : '-'}
                      {formatMoney(tx.amount, tx.currency)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.name}`}
                          className="p-1.5 text-slate-400 hover:text-[#0F172A] rounded cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          aria-label={`Delete ${tx.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recurring Schedules */}
      {recurring.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Recurring {mode === 'income' ? 'Income' : 'Expense'} Schedules
          </h3>
          <div className="divide-y divide-slate-100">
            {recurring.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">{r.name}</p>
                  <p className="text-xs text-slate-500 capitalize">
                    {r.frequency} · Next run {formatShortDate(r.nextRunDate)} ·{' '}
                    {r.isActive ? 'Active' : 'Paused'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num text-sm font-semibold text-[#0F172A]">
                    {formatMoney(r.amount, r.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRecurring(r)}
                    className="p-1.5 text-slate-500 hover:text-[#0F172A] border border-slate-200 rounded-md cursor-pointer"
                    aria-label={r.isActive ? 'Pause schedule' : 'Resume schedule'}
                  >
                    {r.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRecurring(r.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Delete recurring schedule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Delete "{deleteTarget.name}"?
            </h3>
            <p className="text-xs text-slate-600">
              Deleting this transaction will automatically reverse its impact on{' '}
              {deleteTarget.accountName}.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteTx}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
