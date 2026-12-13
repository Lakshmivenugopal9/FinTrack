import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { todayDateInput } from '../../lib/format.ts';
import type { AccountItem, CategoryItem, CustomLabelItem, TransactionItem } from '../../types/finance.ts';

interface QuickTransactionModalProps {
  open: boolean;
  defaultType?: 'income' | 'expense';
  editingTransaction?: TransactionItem | null;
  onClose: () => void;
  onSaved: () => void;
}

const PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Debit Card', 'Credit Card', 'Cash', 'Cheque', 'Auto-Debit'];

export const QuickTransactionModal: React.FC<QuickTransactionModalProps> = ({
  open,
  defaultType = 'expense',
  editingTransaction = null,
  onClose,
  onSaved,
}) => {
  const { preferences, currencies } = useAuth();
  const [type, setType] = useState<'income' | 'expense'>(defaultType);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [labels, setLabels] = useState<CustomLabelItem[]>([]);

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(preferences?.baseCurrency || 'INR');
  const [accountId, setAccountId] = useState<number>(0);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [counterparty, setCounterparty] = useState('');
  const [date, setDate] = useState(todayDateInput());
  const [notes, setNotes] = useState('');
  const [color, setColor] = useState('#0F172A');
  const [selectedLabelIds, setSelectedLabelIds] = useState<number[]>([]);
  const [newLabelName, setNewLabelName] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [fixedDay, setFixedDay] = useState('1');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');

    const loadDeps = async () => {
      try {
        const [accResp, catResp, lblResp] = await Promise.all([
          authFetch('/api/accounts'),
          authFetch('/api/categories'),
          authFetch('/api/labels'),
        ]);
        if (accResp.ok) {
          const d = await accResp.json();
          setAccounts(d.accounts || []);
          if (!editingTransaction && d.accounts?.length > 0) {
            setAccountId(d.accounts[0].id);
            setCurrency(d.accounts[0].currency);
          }
        }
        if (catResp.ok) {
          const c = await catResp.json();
          setCategories(c.categories || []);
        }
        if (lblResp.ok) {
          const l = await lblResp.json();
          setLabels(l.labels || []);
        }
      } catch {
        setError('Unable to load accounts and categories.');
      }
    };
    loadDeps();
  }, [open, editingTransaction]);

  useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      setType(editingTransaction.type === 'income' ? 'income' : 'expense');
      setName(editingTransaction.name);
      setAmount(String(editingTransaction.amount));
      setCurrency(editingTransaction.currency);
      setAccountId(editingTransaction.accountId);
      setCategoryId(editingTransaction.categoryId || 0);
      setPaymentMethod(editingTransaction.paymentMethod || 'UPI');
      setCounterparty(editingTransaction.counterparty || '');
      setDate(editingTransaction.date);
      setNotes(editingTransaction.notes || '');
      setColor(editingTransaction.color || '#0F172A');
      setSelectedLabelIds((editingTransaction.labels || []).map((l) => l.id));
      setIsRecurring(false);
    } else {
      setType(defaultType);
      setName('');
      setAmount('');
      setCounterparty('');
      setDate(todayDateInput());
      setNotes('');
      setColor(defaultType === 'income' ? '#16A34A' : '#0F172A');
      setSelectedLabelIds([]);
      setIsRecurring(false);
    }
  }, [open, defaultType, editingTransaction]);

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (filteredCategories.length > 0 && !filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [type, categories, categoryId, filteredCategories]);

  if (!open) return null;

  const handleAddLabel = async () => {
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    const resp = await authFetch('/api/labels', {
      method: 'POST',
      body: JSON.stringify({ name: trimmed, color }),
    });
    if (resp.ok) {
      const data = await resp.json();
      setLabels((prev) => [...prev, data.label]);
      setSelectedLabelIds((prev) => [...prev, data.label.id]);
      setNewLabelName('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!accountId) {
      setError('Create an account first under Accounts before recording a transaction.');
      return;
    }
    setSaving(true);
    try {
      const selectedCat = filteredCategories.find((c) => c.id === categoryId);
      const url = editingTransaction
        ? `/api/transactions/${editingTransaction.id}`
        : '/api/transactions';
      const method = editingTransaction ? 'PATCH' : 'POST';

      const resp = await authFetch(url, {
        method,
        body: JSON.stringify({
          type,
          name: name.trim(),
          amount: Number(amount),
          currency,
          accountId,
          categoryId: categoryId || null,
          categoryName: selectedCat?.name || 'General',
          paymentMethod,
          counterparty: counterparty.trim(),
          date,
          notes: notes.trim(),
          color: selectedCat?.color || color,
          labelIds: selectedLabelIds,
          isRecurring: !editingTransaction && isRecurring,
          frequency,
          fixedDay: isRecurring ? Number(fixedDay) : null,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not save transaction.');
        setSaving(false);
        return;
      }
      setSaving(false);
      onSaved();
      onClose();
    } catch {
      setError('Network error saving transaction.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 space-y-5 my-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#0F172A]">
            {editingTransaction ? 'Edit Transaction' : 'Record Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-500 hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!editingTransaction && (
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setType('expense')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'expense' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => setType('income')}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                type === 'income' ? 'bg-white text-[#15803D] shadow-sm' : 'text-slate-600'
              }`}
            >
              Income
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {type === 'income' ? 'Income Title' : 'Expense Title'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={type === 'income' ? 'e.g. Monthly Salary' : 'e.g. Weekly Groceries'}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount</label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 text-sm font-mono-num border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {(currencies.length > 0 ? currencies : [{ code: 'INR' }, { code: 'USD' }, { code: 'EUR' }]).map(
                  (c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {type === 'income' ? 'Receiving Account' : 'Payment Source Account'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(Number(e.target.value))}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {accounts.length === 0 && <option value={0}>No accounts yet</option>}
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
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {type === 'income' ? 'Payer Name' : 'Merchant / Receiver'}
              </label>
              <input
                type="text"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder={type === 'income' ? 'Employer or client' : 'Store or payee'}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Accent Color</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-9 px-1 py-1 border border-slate-200 rounded-lg bg-white cursor-pointer"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional context or reference"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {/* Custom Labels */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="block text-xs font-medium text-slate-700">Custom Labels</label>
            <div className="flex flex-wrap gap-2">
              {labels.map((l) => {
                const active = selectedLabelIds.includes(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      setSelectedLabelIds((prev) =>
                        active ? prev.filter((id) => id !== l.id) : [...prev, l.id],
                      )
                    }
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newLabelName}
                onChange={(e) => setNewLabelName(e.target.value)}
                placeholder="Create new label..."
                className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddLabel}
                className="px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                Add Label
              </button>
            </div>
          </div>

          {/* Recurring Option */}
          {!editingTransaction && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                />
                <span>Make this a recurring {type}</span>
              </label>

              {isRecurring && (
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Frequency</label>
                    <select
                      value={frequency}
                      onChange={(e) =>
                        setFrequency(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Fixed Day (1–28)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="28"
                      value={fixedDay}
                      onChange={(e) => setFixedDay(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : editingTransaction ? 'Save Changes' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
