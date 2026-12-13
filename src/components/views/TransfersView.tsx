import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate, todayDateInput } from '../../lib/format.ts';
import type { AccountItem, TransferItem } from '../../types/finance.ts';

export const TransfersView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [fromId, setFromId] = useState<number>(0);
  const [toId, setToId] = useState<number>(0);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayDateInput());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    const [accResp, trResp] = await Promise.all([
      authFetch('/api/accounts'),
      authFetch('/api/transfers'),
    ]);
    if (accResp.ok) {
      const list: AccountItem[] = (await accResp.json()).accounts || [];
      setAccounts(list);
      if (list.length >= 2) {
        setFromId((prev) => prev || list[0].id);
        setToId((prev) => prev || list[1].id);
      }
    }
    if (trResp.ok) {
      setTransfers((await trResp.json()).transfers || []);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const resp = await authFetch('/api/transfers', {
        method: 'POST',
        body: JSON.stringify({
          fromAccountId: fromId,
          toAccountId: toId,
          amount: Number(amount),
          date,
          notes,
        }),
      });
      const d = await resp.json();
      if (!resp.ok) {
        setError(d.error || 'Transfer failed.');
      } else {
        setAmount('');
        setNotes('');
        setSuccess('Transfer executed atomically. Income and expense totals remain unaffected.');
        await loadData();
        onChanged();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReverse = async (id: number) => {
    const resp = await authFetch(`/api/transfers/${id}`, { method: 'DELETE' });
    if (resp.ok) {
      await loadData();
      onChanged();
    }
  };

  const sourceAcc = accounts.find((a) => a.id === fromId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#0F172A]">Money Transfers</h2>
        <p className="text-sm text-slate-500">
          Move funds between physical wallets, bank accounts, and custom accounts. Transfers are
          never counted as income or expenses.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">New Transfer</h3>
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {success}
            </div>
          )}

          {accounts.length < 2 ? (
            <p className="text-xs text-slate-500 py-4">
              Create at least two accounts (for example, a Physical Wallet and a Bank Account) to
              record transfers.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source Account
                </label>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatMoney(a.currentBalance, a.currency)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Destination Account
                </label>
                <select
                  value={toId}
                  onChange={(e) => setToId(Number(e.target.value))}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount {sourceAcc ? `(${sourceAcc.currency})` : ''}
                  </label>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. ATM cash withdrawal or bank deposit"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {submitting ? 'Transferring...' : 'Execute Transfer'}
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Transfer History
            </h3>
            <span className="font-mono-num text-xs text-slate-500">{transfers.length} records</span>
          </div>

          {transfers.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No account transfers recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transfers.map((tr) => (
                <div key={tr.id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] flex items-center gap-2 flex-wrap">
                      <span>{tr.fromAccountName}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      <span>{tr.toAccountName}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatShortDate(tr.date)}
                      {tr.notes ? ` · ${tr.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono-num">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {formatMoney(tr.amount, tr.fromCurrency)}
                      </p>
                      {tr.fromCurrency !== tr.toCurrency && (
                        <p className="text-[11px] text-[#16A34A]">
                          → {formatMoney(tr.convertedAmount, tr.toCurrency)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReverse(tr.id)}
                      aria-label="Reverse transfer"
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
