import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Fingerprint, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { FinTrackLogo } from '../brand/FinTrackLogo.tsx';

interface AuthViewProps {
  initialMode?: 'login' | 'register' | 'forgot' | 'reset' | 'verify';
  initialToken?: string;
  onBackToLanding: () => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode = 'login',
  initialToken = '',
  onBackToLanding,
}) => {
  const {
    loginWithEmail,
    registerWithEmail,
    loginWithGooglePopup,
    loginWithPasskey,
    forgotPassword,
    confirmPasswordResetCode,
    verifyEmailCode,
  } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot' | 'reset' | 'verify'>(
    initialMode,
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [previewToken, setPreviewToken] = useState('');
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vt = params.get('verifyToken');
    const rt = params.get('resetToken');
    const fbMode = params.get('mode');
    const oobCode = params.get('oobCode');

    if (fbMode === 'verifyEmail' && oobCode) {
      setTokenInput(oobCode);
      setMode('verify');
    } else if (fbMode === 'resetPassword' && oobCode) {
      setTokenInput(oobCode);
      setMode('reset');
    } else if (vt) {
      setTokenInput(vt);
      setMode('verify');
    } else if (rt) {
      setTokenInput(rt);
      setMode('reset');
    }
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    const res = await loginWithEmail(email, password);
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Sign in failed.');
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!acceptedTerms || !acceptedPrivacy) {
      setError('Please accept both the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setSubmitting(true);
    const res = await registerWithEmail({
      email,
      password,
      displayName,
      acceptedTerms,
      acceptedPrivacy,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Registration failed.');
    } else if (res.previewToken) {
      setPreviewToken(res.previewToken);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setSubmitting(true);
    const res = await loginWithGooglePopup();
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Google sign-in failed.');
  };

  const handlePasskeyLogin = async () => {
    setError('');
    setSubmitting(true);
    const res = await loginWithPasskey(email);
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'Passkey sign-in failed.');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    const res = await forgotPassword(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Request failed.');
    } else {
      setInfoMessage('Password reset email sent. Check your inbox and follow the link to choose a new password.');
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    const res = await confirmPasswordResetCode(tokenInput, newPassword);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Password reset failed.');
    } else {
      setInfoMessage('Password updated. You can now sign in.');
      setPreviewToken('');
      setMode('login');
    }
  };

  const handleVerifyEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setSubmitting(true);
    const res = await verifyEmailCode(tokenInput);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Verification failed.');
    } else {
      setInfoMessage('Email verified successfully. Sign in to access your workspace.');
      setMode('login');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] grid lg:grid-cols-12">
      {/* Left Obsidian Showcase Panel */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[#0B1120] text-white p-12 flex-col justify-between">
        <div>
          <button
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer mb-10"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to overview</span>
          </button>
          <FinTrackLogo size="lg" tone="light" />
          <p className="text-sm font-medium text-emerald-400 mt-6">
            Small steps today. Stronger finances tomorrow.
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight mt-3 leading-snug text-balance">
            Your cash wallets, bank accounts, budgets, and goals—in one honest ledger.
          </h2>
        </div>

        <div className="divide-y divide-white/10 border-t border-white/10 text-sm">
          <div className="py-4">
            <p className="font-semibold text-white">Atomic Accounting</p>
            <p className="text-xs text-slate-400 mt-1">
              Transfers and goal contributions never inflate your expense reports.
            </p>
          </div>
          <div className="py-4">
            <p className="font-semibold text-white">Multi-Currency Ready</p>
            <p className="text-xs text-slate-400 mt-1">
              INR default with 9 global currencies and transparent balance reconciliation.
            </p>
          </div>
          <div className="pt-4">
            <p className="font-semibold text-white">Private by Architecture</p>
            <p className="text-xs text-slate-400 mt-1">
              Salted scrypt hashing, verified Google OAuth, and optional WebAuthn passkeys.
            </p>
          </div>
        </div>
      </aside>

      {/* Right Auth Form Column */}
      <div className="lg:col-span-7 flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="max-w-md w-full mx-auto">
          <button
            onClick={onBackToLanding}
            className="lg:hidden inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#0B1120] mb-6 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to overview</span>
          </button>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div>
              <div className="lg:hidden mb-3">
                <FinTrackLogo size="sm" />
              </div>
              <h1 className="font-display text-2xl font-bold text-[#0B1120]">
              {mode === 'login' && 'Sign in to your workspace'}
              {mode === 'register' && 'Create your financial account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Choose a new password'}
              {mode === 'verify' && 'Verify your email address'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Small steps today. Stronger finances tomorrow.
            </p>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                    }}
                    className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password (minimum 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    I accept the{' '}
                    <button
                      type="button"
                      onClick={() => setLegalModal('terms')}
                      className="text-[#0F172A] font-semibold underline cursor-pointer"
                    >
                      Terms of Service
                    </button>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedPrivacy}
                    onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    I consent to the{' '}
                    <button
                      type="button"
                      onClick={() => setLegalModal('privacy')}
                      className="text-[#0F172A] font-semibold underline cursor-pointer"
                    >
                      Privacy Policy
                    </button>
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {submitting ? 'Generating reset...' : 'Request Password Reset'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
              >
                Back to sign in
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              {previewToken && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  <p className="font-semibold">Reset Token Ready</p>
                  <p className="text-slate-500">
                    Outbound email requires configuring RESEND_API_KEY and EMAIL_FROM. Use your
                    generated token below to complete reset:
                  </p>
                  <p className="font-mono-num text-[11px] break-all text-[#0F172A]">{previewToken}</p>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Reset Token
                </label>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}

          {mode === 'verify' && (
            <form onSubmit={handleVerifyEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Verification Token
                </label>
                <input
                  type="text"
                  required
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter verification token"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {submitting ? 'Verifying...' : 'Verify Email'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-xs font-medium text-slate-600 hover:text-[#0F172A] cursor-pointer"
              >
                Return to sign in
              </button>
            </form>
          )}

          {(mode === 'login' || mode === 'register') && (
            <>
              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-xs text-slate-400">or continue with</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-[#0F172A] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-[#0F172A]" />
                  <span>Continue with Google</span>
                </button>

                {mode === 'login' && typeof window !== 'undefined' && 'PublicKeyCredential' in window && (
                  <button
                    type="button"
                    onClick={handlePasskeyLogin}
                    disabled={submitting}
                    className="w-full py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <Fingerprint className="w-4 h-4 text-[#15803D]" />
                    <span>Sign in with Biometric Passkey</span>
                  </button>
                )}
              </div>
            </>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Encrypted session</span>
            </span>
            <button
              type="button"
              onClick={() => setMode('verify')}
              className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Have a verification token?</span>
            </button>
            </div>
          </div>
        </div>
      </div>

      {legalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0F172A]">
              {legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {legalModal === 'terms'
                ? 'This application provides personal financial tracking, budgeting, and educational resources. It does not offer personalized investment, legal, or tax advice.'
                : 'Your financial accounts, transactions, and settings are isolated strictly to your authenticated profile. Passwords use salted scrypt hashing and optional WebAuthn passkeys never transmit raw biometric data.'}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
