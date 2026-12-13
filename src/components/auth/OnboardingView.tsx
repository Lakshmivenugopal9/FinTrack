import React, { useState } from 'react';
import { CheckCircle2, Fingerprint, Shield, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { FinTrackLogo } from '../brand/FinTrackLogo.tsx';
import { TiltCard } from '../ui/MotionPrimitives.tsx';

export const OnboardingView: React.FC = () => {
  const { user, currencies, refreshSession } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [baseCurrency, setBaseCurrency] = useState('INR');
  const [preferredCurrency, setPreferredCurrency] = useState('INR');
  const [createStarterAccount, setCreateStarterAccount] = useState(true);
  const [accountName, setAccountName] = useState('Cash Wallet');
  const [accountType, setAccountType] = useState<'wallet' | 'bank' | 'custom'>('wallet');
  const [initialBalance, setInitialBalance] = useState('0');
  const [notifyLowBalance, setNotifyLowBalance] = useState(true);
  const [notifyBudgetExceeded, setNotifyBudgetExceeded] = useState(true);
  const [notifyUpcomingPayments, setNotifyUpcomingPayments] = useState(true);
  const [biometricLockEnabled, setBiometricLockEnabled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const currencyList =
    currencies.length > 0
      ? currencies
      : [
          { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
          { code: 'USD', name: 'US Dollar', symbol: '$' },
          { code: 'EUR', name: 'Euro', symbol: '€' },
          { code: 'GBP', name: 'British Pound', symbol: '£' },
        ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const resp = await authFetch('/api/auth/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          displayName: displayName.trim() || user?.email?.split('@')[0] || 'User',
          baseCurrency,
          preferredCurrency,
          biometricLockEnabled,
          notifications: {
            notifyLowBalance,
            notifyHighBalance: true,
            notifyBudgetNear: true,
            notifyBudgetExceeded,
            notifyUpcomingPayments,
            notifyRecurring: true,
            notifySavingsMilestones: true,
            notifySummaries: true,
          },
          initialAccount: createStarterAccount
            ? {
                name: accountName.trim() || 'Cash Wallet',
                type: accountType,
                currency: baseCurrency,
                initialBalance: Number(initialBalance) || 0,
              }
            : undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not complete initial setup.');
      } else {
        await refreshSession();
      }
    } catch {
      setError('Network error saving preferences.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <TiltCard maxTilt={2} sheenOpacity={0.04} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-8">
          <div>
            <div className="flex items-center justify-between gap-4">
              <FinTrackLogo size="sm" />
              <span className="text-xs font-semibold text-[#10B981]">Initial Setup</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-4">
            Configure your personal financial workspace
          </h1>
          <p className="text-sm text-slate-600 mt-2">
            Set your display name, default currencies, alerts, and optional first wallet or bank
            account. All settings can be updated anytime.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="How should we address you?"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Base Currency
              </label>
              <select
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {currencyList.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Preferred Display Currency
              </label>
              <select
                value={preferredCurrency}
                onChange={(e) => setPreferredCurrency(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {currencyList.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Starter Account */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#0F172A]" />
                <span className="text-sm font-semibold text-[#0F172A]">
                  Create your first account
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createStarterAccount}
                  onChange={(e) => setCreateStarterAccount(e.target.checked)}
                />
                <span>Include now</span>
              </label>
            </div>

            {createStarterAccount && (
              <div className="grid sm:grid-cols-3 gap-4 bg-[#F8FAFC] p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as 'wallet' | 'bank' | 'custom')}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="wallet">Physical Wallet</option>
                    <option value="bank">Bank Account</option>
                    <option value="custom">Custom Account</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opening Balance ({baseCurrency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={initialBalance}
                    onChange={(e) => setInitialBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Alerts & Security Preferences */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Shield className="w-4 h-4 text-[#15803D]" />
              <span>Notifications &amp; Security</span>
            </div>

            <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer py-1">
              <span>Low account balance alerts</span>
              <input
                type="checkbox"
                checked={notifyLowBalance}
                onChange={(e) => setNotifyLowBalance(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer py-1">
              <span>Budget near-limit &amp; exceeded alerts</span>
              <input
                type="checkbox"
                checked={notifyBudgetExceeded}
                onChange={(e) => setNotifyBudgetExceeded(e.target.checked)}
              />
            </label>

            <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer py-1">
              <span>Upcoming planned payment reminders</span>
              <input
                type="checkbox"
                checked={notifyUpcomingPayments}
                onChange={(e) => setNotifyUpcomingPayments(e.target.checked)}
              />
            </label>

            {typeof window !== 'undefined' && 'PublicKeyCredential' in window && (
              <label className="flex items-center justify-between text-sm text-slate-700 cursor-pointer py-1">
                <span className="inline-flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-[#15803D]" />
                  <span>Enable biometric / passkey preference (enroll in Settings)</span>
                </span>
                <input
                  type="checkbox"
                  checked={biometricLockEnabled}
                  onChange={(e) => setBiometricLockEnabled(e.target.checked)}
                />
              </label>
            )}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving setup...' : 'Enter Dashboard'}</span>
            </button>
          </div>
        </form>
        </TiltCard>
      </div>
    </div>
  );
};
