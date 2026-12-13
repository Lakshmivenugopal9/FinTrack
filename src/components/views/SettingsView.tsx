import React, { useState } from 'react';
import { CheckCircle2, Fingerprint, KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { authFetch } from '../../lib/firebase.ts';

export const SettingsView: React.FC = () => {
  const { user, preferences, passkeys, currencies, refreshSession, savePreferences, changePassword } =
    useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [baseCurrency, setBaseCurrency] = useState(preferences?.baseCurrency || 'INR');
  const [preferredCurrency, setPreferredCurrency] = useState(
    preferences?.preferredCurrency || 'INR',
  );
  const [notifyPrefs, setNotifyPrefs] = useState({
    notifyLowBalance: preferences?.notifyLowBalance ?? true,
    notifyHighBalance: preferences?.notifyHighBalance ?? true,
    notifyBudgetNear: preferences?.notifyBudgetNear ?? true,
    notifyBudgetExceeded: preferences?.notifyBudgetExceeded ?? true,
    notifyUpcomingPayments: preferences?.notifyUpcomingPayments ?? true,
    notifyRecurring: preferences?.notifyRecurring ?? true,
    notifySavingsMilestones: preferences?.notifySavingsMilestones ?? true,
    notifySummaries: preferences?.notifySummaries ?? true,
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [browserPermission, setBrowserPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const res = await savePreferences({
      displayName,
      baseCurrency,
      preferredCurrency,
      ...notifyPrefs,
    });
    if (res.ok) {
      setMessage('Profile and preferences saved.');
    } else {
      setError(res.error || 'Failed to save preferences.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const res = await changePassword(currentPassword, newPassword);
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated successfully.');
    } else {
      setError(res.error || 'Could not update password.');
    }
  };

  const handleEnrollPasskey = async () => {
    setMessage('');
    setError('');
    try {
      if (!window.PublicKeyCredential) {
        setError('WebAuthn passkeys are not supported in this browser.');
        return;
      }
      const optResp = await authFetch('/api/auth/passkey/register-options', { method: 'POST' });
      const isJson = (optResp.headers.get('content-type') || '').toLowerCase().includes('application/json');
      if (!isJson) {
        setError('Passkey enrollment requires the backend server.');
        return;
      }
      const opts = await optResp.json();
      if (!optResp.ok) {
        setError(opts.error || 'Could not start passkey enrollment.');
        return;
      }

      const challengeBytes = Uint8Array.from(
        atob(opts.challenge.replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0),
      );
      const userIdBytes = new TextEncoder().encode(opts.user.id);

      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: challengeBytes,
          rp: { name: 'Smart Financial Planner' },
          user: {
            id: userIdBytes,
            name: opts.user.name,
            displayName: opts.user.displayName,
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: { userVerification: 'preferred' },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (!cred) {
        setError('Passkey creation cancelled.');
        return;
      }

      const verifyResp = await authFetch('/api/auth/passkey/register-verify', {
        method: 'POST',
        body: JSON.stringify({
          challenge: opts.challenge,
          credentialId: cred.id,
          publicKey: btoa(String.fromCharCode(...new Uint8Array(cred.rawId))),
          deviceName: navigator.platform || 'Registered Device',
        }),
      });
      if (verifyResp.ok) {
        await refreshSession();
        setMessage('Device passkey registered. Public-key credential stored securely.');
      } else {
        setError('Failed to save passkey.');
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Biometric passkey prompt blocked or unavailable in iframe context.',
      );
    }
  };

  const handleDeletePasskey = async (id: number) => {
    await authFetch(`/api/auth/passkey/${id}`, { method: 'DELETE' });
    await refreshSession();
  };

  const requestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setBrowserPermission(res);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-bold text-[#0F172A]">Settings &amp; Security</h2>
        <p className="text-sm text-slate-500">
          Manage your currencies, notification triggers, password, and device passkeys.
        </p>
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Profile & Currency */}
      <form
        onSubmit={handleSavePrefs}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <h3 className="font-display text-base font-semibold text-[#0F172A]">
          Profile &amp; Currencies
        </h3>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Base Currency</label>
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {(currencies.length > 0 ? currencies : [{ code: 'INR', name: 'Indian Rupee' }]).map(
                (c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Preferred Dashboard Currency
            </label>
            <select
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {(currencies.length > 0 ? currencies : [{ code: 'INR', name: 'Indian Rupee' }]).map(
                (c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#0F172A]">Notification Preferences</h4>
            {browserPermission === 'default' && (
              <button
                type="button"
                onClick={requestBrowserNotifications}
                className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
              >
                Enable browser permission
              </button>
            )}
          </div>
          {(
            [
              ['notifyLowBalance', 'Low account balance alerts'],
              ['notifyHighBalance', 'High account balance milestones'],
              ['notifyBudgetNear', 'Budget nearing limit alerts'],
              ['notifyBudgetExceeded', 'Budget exceeded alerts'],
              ['notifyUpcomingPayments', 'Upcoming planned payment reminders'],
              ['notifyRecurring', 'Recurring income and expense notifications'],
              ['notifySavingsMilestones', 'Savings goal milestone notifications'],
              ['notifySummaries', 'Important financial summaries'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between py-1 text-sm text-slate-700 cursor-pointer"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={notifyPrefs[key]}
                onChange={(e) =>
                  setNotifyPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                }
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* Biometric / Passkey Security */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Fingerprint className="w-4 h-4 text-[#15803D]" />
              <span>Passkey &amp; Biometric Authentication</span>
            </h3>
            <p className="text-xs text-slate-500">
              Register a WebAuthn device passkey. Only your public credential identifier is stored;
              raw biometric information never leaves your device.
            </p>
          </div>
          <button
            type="button"
            onClick={handleEnrollPasskey}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
          >
            Register Passkey
          </button>
        </div>

        {passkeys.length > 0 && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
            {passkeys.map((pk) => (
              <div key={pk.id} className="py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  <span className="font-medium text-[#0F172A]">{pk.deviceName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePasskey(pk.id)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Password Update */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h3 className="font-display text-base font-semibold text-[#0F172A] flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[#0F172A]" />
          <span>Update Password</span>
        </h3>
        <div className="grid sm:grid-cols-2 gap-4">
          {user?.authProvider === 'password' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              New Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2 text-sm font-semibold text-[#0F172A] bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            Update Password
          </button>
        </div>
      </form>
    </div>
  );
};
