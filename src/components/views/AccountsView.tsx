import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CreditCard,
  Plus,
  Scale,
  SlidersHorizontal,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { formatMoney, formatShortDate } from '../../lib/format.ts';
import type { AccountItem, TransactionItem } from '../../types/finance.ts';
import { BalanceAreaChart } from '../charts/FinanceCharts.tsx';
import { AnimatedCurrency, TiltCard } from '../ui/MotionPrimitives.tsx';

export const AccountsView: React.FC<{ refreshKey: number; onChanged: () => void }> = ({
  refreshKey,
  onChanged,
}) => {
  const { preferences, currencies } = useAuth();
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<AccountItem | null>(null);
  const [accountTxs, setAccountTxs] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create Account Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'wallet' | 'bank' | 'custom'>('bank');
  const [newCurrency, setNewCurrency] = useState(preferences?.baseCurrency || 'INR');
  const [newInitBal, setNewInitBal] = useState('0');
  const [newDesc, setNewDesc] = useState('');
  const [newLowAlert, setNewLowAlert] = useState('');
  const [newHighAlert, setNewHighAlert] = useState('');

  // Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<AccountItem | null>(null);
  const [adjustNewBal, setAdjustNewBal] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Alert Config Modal
  const [alertTarget, setAlertTarget] = useState<AccountItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLowAlert, setEditLowAlert] = useState('');
  const [editHighAlert, setEditHighAlert] = useState('');

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<AccountItem | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await authFetch('/api/accounts');
      if (resp.ok) {
        const d = await resp.json();
        setAccounts(d.accounts || []);
      }
    } catch {
      setError('Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts, refreshKey]);

  const openDetail = async (acc: AccountItem) => {
    setSelectedAccount(acc);
    const resp = await authFetch(`/api/accounts/${acc.id}`);
    if (resp.ok) {
      const d = await resp.json();
      setSelectedAccount(d.account);
      setAccountTxs(d.transactions || []);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const resp = await authFetch('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({
        name: newName,
        type: newType,
        currency: newCurrency,
        initialBalance: Number(newInitBal) || 0,
        description: newDesc,
        lowBalanceAlert: newLowAlert !== '' ? Number(newLowAlert) : null,
        highBalanceAlert: newHighAlert !== '' ? Number(newHighAlert) : null,
        color: newType === 'wallet' ? '#0F172A' : '#16A34A',
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Could not create account.');
      return;
    }
    setCreateOpen(false);
    setNewName('');
    setNewInitBal('0');
    setNewDesc('');
    setNewLowAlert('');
    setNewHighAlert('');
    await loadAccounts();
    onChanged();
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setError('');
    const resp = await authFetch(`/api/accounts/${adjustTarget.id}/adjust`, {
      method: 'POST',
      body: JSON.stringify({
        newBalance: Number(adjustNewBal),
        reason: adjustReason,
      }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Adjustment failed.');
      return;
    }
    const targetId = adjustTarget.id;
    setAdjustTarget(null);
    setAdjustReason('');
    await loadAccounts();
    if (selectedAccount?.id === targetId) {
      await openDetail({ ...adjustTarget, currentBalance: Number(adjustNewBal) });
    }
    onChanged();
  };

  const handleUpdateAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTarget) return;
    const resp = await authFetch(`/api/accounts/${alertTarget.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: editName,
        description: editDesc,
        lowBalanceAlert: editLowAlert !== '' ? Number(editLowAlert) : null,
        highBalanceAlert: editHighAlert !== '' ? Number(editHighAlert) : null,
      }),
    });
    if (resp.ok) {
      const targetId = alertTarget.id;
      setAlertTarget(null);
      await loadAccounts();
      if (selectedAccount?.id === targetId) {
        await openDetail(alertTarget);
      }
      onChanged();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const resp = await authFetch(`/api/accounts/${deleteTarget.id}`, { method: 'DELETE' });
    if (resp.ok) {
      if (selectedAccount?.id === deleteTarget.id) setSelectedAccount(null);
      setDeleteTarget(null);
      await loadAccounts();
      onChanged();
    }
  };

  if (selectedAccount) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedAccount(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to all accounts</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAdjustTarget(selectedAccount);
                setAdjustNewBal(String(selectedAccount.currentBalance));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Record Adjustment</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAlertTarget(selectedAccount);
                setEditName(selectedAccount.name);
                setEditDesc(selectedAccount.description || '');
                setEditLowAlert(
                  selectedAccount.lowBalanceAlert !== null
                    ? String(selectedAccount.lowBalanceAlert)
                    : '',
                );
                setEditHighAlert(
                  selectedAccount.highBalanceAlert !== null
                    ? String(selectedAccount.highBalanceAlert)
                    : '',
                );
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Settings &amp; Alerts</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 capitalize">
                {selectedAccount.type === 'wallet' ? 'Physical Wallet' : selectedAccount.type} ·{' '}
                {selectedAccount.currency}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#0F172A] mt-0.5">
                {selectedAccount.name}
              </h2>
              {selectedAccount.description && (
                <p className="text-sm text-slate-600 mt-1">{selectedAccount.description}</p>
              )}
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Current Balance</p>
              <p className="font-mono-num text-3xl font-bold text-[#0F172A]">
                {formatMoney(selectedAccount.currentBalance, selectedAccount.currency)}
              </p>
              <p
                className={`font-mono-num text-xs mt-1 ${
                  (selectedAccount.changePct30d || 0) >= 0 ? 'text-[#16A34A]' : 'text-red-600'
                }`}
              >
                {(selectedAccount.changePct30d || 0) >= 0 ? '+' : ''}
                {selectedAccount.changePct30d ?? 0}% over last 30 days
              </p>
            </div>
          </div>

          <BalanceAreaChart
            data={selectedAccount.balanceHistory30d || []}
            currency={selectedAccount.currency}
            height={220}
          />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Account Transaction History
            </h3>
            <span className="text-xs text-slate-500 font-mono-num">
              {accountTxs.length} entries
            </span>
          </div>
          {accountTxs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-6">Title</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-6 text-right">Balance Impact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {accountTxs.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-medium text-[#0F172A]">{tx.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-500 capitalize">
                        {tx.type.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{tx.categoryName}</td>
                      <td className="py-3 px-4 text-xs font-mono-num text-slate-500">
                        {formatShortDate(tx.date)}
                      </td>
                      <td
                        className={`py-3 px-6 text-right font-mono-num font-semibold ${
                          tx.signedDelta >= 0 ? 'text-[#16A34A]' : 'text-[#0F172A]'
                        }`}
                      >
                        {tx.signedDelta >= 0 ? '+' : '-'}
                        {formatMoney(Math.abs(tx.signedDelta), selectedAccount.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-400">
              No ledger entries on this account yet.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Accounts &amp; Physical Wallets
          </h2>
          <p className="text-sm text-slate-500">
            Balances update strictly through transactions, transfers, or transparent adjustments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Account</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <Wallet className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            No accounts configured yet
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Create your physical cash wallet, bank accounts, or custom savings accounts to start
            recording income and expenses.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Account</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {accounts.map((acc) => {
            const Icon =
              acc.type === 'wallet' ? Wallet : acc.type === 'bank' ? Building2 : CreditCard;
            return (
              <TiltCard
                key={acc.id}
                maxTilt={4}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-slate-100 text-[#0F172A]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#0F172A] truncate">
                          {acc.name}
                        </h3>
                        <p className="text-xs text-slate-500 capitalize">
                          {acc.type === 'wallet' ? 'Physical Wallet' : acc.type} · {acc.currency}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(acc)}
                      aria-label={`Delete ${acc.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <AnimatedCurrency
                      value={acc.currentBalance}
                      formatter={(v) => formatMoney(v, acc.currency)}
                      className="block font-mono-num text-2xl font-bold text-[#0F172A]"
                    />
                    <p
                      className={`font-mono-num text-xs mt-0.5 ${
                        (acc.changePct30d || 0) >= 0 ? 'text-[#16A34A]' : 'text-red-600'
                      }`}
                    >
                      {(acc.changePct30d || 0) >= 0 ? '+' : ''}
                      {acc.changePct30d ?? 0}% (30d)
                    </p>
                  </div>

                  <div className="h-16">
                    <BalanceAreaChart
                      data={acc.balanceHistory30d || []}
                      currency={acc.currency}
                      height={58}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => openDetail(acc)}
                    className="font-semibold text-[#0F172A] hover:underline cursor-pointer"
                  >
                    View Ledger &amp; 30d Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustTarget(acc);
                      setAdjustNewBal(String(acc.currentBalance));
                    }}
                    className="text-slate-500 hover:text-[#0F172A] cursor-pointer"
                  >
                    Adjust
                  </button>
                </div>
              </TiltCard>
            );
          })}
        </div>
      )}

      {/* Create Account Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">Create New Account</h3>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. HDFC Savings or Cash Wallet"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as 'wallet' | 'bank' | 'custom')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="wallet">Physical Wallet</option>
                    <option value="bank">Bank Account</option>
                    <option value="custom">Custom Account</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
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
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Initial Balance
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newInitBal}
                  onChange={(e) => setNewInitBal(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Account purpose or institution"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low Balance Alert
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newLowAlert}
                    onChange={(e) => setNewLowAlert(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    High Balance Milestone
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={newHighAlert}
                    onChange={(e) => setNewHighAlert(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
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
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transparent Balance Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Transparent Balance Adjustment
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Direct overwrites are disabled to preserve ledger integrity. Entering a reconciled
              balance for <strong>{adjustTarget.name}</strong> logs a transparent adjustment record.
            </p>
            <form onSubmit={handleAdjust} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Actual Reconciled Balance ({adjustTarget.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={adjustNewBal}
                  onChange={(e) => setAdjustNewBal(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Adjustment Reason
                </label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Cash count reconciliation or bank fee"
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
                >
                  Record Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Alert Settings Modal */}
      {alertTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              Account Details &amp; Alerts
            </h3>
            <form onSubmit={handleUpdateAlerts} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Account Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low Balance Alert
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editLowAlert}
                    onChange={(e) => setEditLowAlert(e.target.value)}
                    placeholder="None"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    High Balance Milestone
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={editHighAlert}
                    onChange={(e) => setEditHighAlert(e.target.value)}
                    placeholder="None"
                    className="w-full px-3 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAlertTarget(null)}
                  className="px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#0F172A]">
              Delete {deleteTarget.name}?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently remove the account and its associated transaction records.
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
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
