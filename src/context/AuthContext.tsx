import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  auth,
  authFetch,
  changeFirebasePassword,
  confirmResetCode,
  ensureAuthPersistence,
  mapFirebaseAuthError,
  onAuthStateChanged,
  registerWithEmailPassword,
  reloadFirebaseUser,
  resendVerificationEmail,
  resolveGoogleRedirect,
  sendPasswordReset,
  setInMemorySessionToken,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  updateFirebaseProfile,
  verifyEmailActionCode,
  type FirebaseUser,
} from '../lib/firebase.ts';
import type { CurrencyRate, PasskeyItem, UserPreferences, UserProfile } from '../types/finance.ts';

const FALLBACK_CURRENCIES: CurrencyRate[] = [
  { id: 1, code: 'INR', name: 'Indian Rupee', symbol: '₹', rateToInr: '1.000000' },
  { id: 2, code: 'USD', name: 'US Dollar', symbol: '$', rateToInr: '84.500000' },
  { id: 3, code: 'EUR', name: 'Euro', symbol: '€', rateToInr: '89.200000' },
  { id: 4, code: 'GBP', name: 'British Pound', symbol: '£', rateToInr: '107.400000' },
  { id: 5, code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', rateToInr: '23.010000' },
  { id: 6, code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', rateToInr: '62.800000' },
  { id: 7, code: 'JPY', name: 'Japanese Yen', symbol: '¥', rateToInr: '0.550000' },
  { id: 8, code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', rateToInr: '59.700000' },
  { id: 9, code: 'AUD', name: 'Australian Dollar', symbol: 'A$', rateToInr: '54.100000' },
];

interface CachedProfileState {
  displayName?: string;
  onboardingCompleted?: boolean;
  preferences?: Partial<UserPreferences>;
}

function getProfileCacheKey(uid: string): string {
  return `fintrack_fb_profile_${uid}`;
}

function readCachedProfile(uid: string): CachedProfileState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getProfileCacheKey(uid));
    return raw ? (JSON.parse(raw) as CachedProfileState) : {};
  } catch {
    return {};
  }
}

function writeCachedProfile(uid: string, patch: CachedProfileState): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readCachedProfile(uid);
    const merged: CachedProfileState = {
      ...current,
      ...patch,
      preferences: {
        ...(current.preferences ?? {}),
        ...(patch.preferences ?? {}),
      },
    };
    window.localStorage.setItem(getProfileCacheKey(uid), JSON.stringify(merged));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function isJsonResponse(resp: Response): boolean {
  const ct = resp.headers.get('content-type') || '';
  return ct.toLowerCase().includes('application/json');
}

function resolveAuthProvider(fbUser: FirebaseUser): string {
  const providers = fbUser.providerData.map((p) => p?.providerId).filter(Boolean);
  if (providers.includes('google.com')) return 'google';
  if (providers.includes('password')) return 'password';
  return providers[0] || 'password';
}

function buildFirebaseSessionState(
  fbUser: FirebaseUser,
  override?: CachedProfileState,
): { user: UserProfile; preferences: UserPreferences } {
  const cached = readCachedProfile(fbUser.uid);
  const authProvider = resolveAuthProvider(fbUser);
  const fallbackName = fbUser.email ? fbUser.email.split('@')[0] : 'Planner';
  const displayName =
    override?.displayName || fbUser.displayName || cached.displayName || fallbackName;
  const onboardingCompleted =
    override?.onboardingCompleted ?? cached.onboardingCompleted ?? false;
  const prefSource = {
    ...(cached.preferences ?? {}),
    ...(override?.preferences ?? {}),
  };

  return {
    user: {
      id: 0,
      uid: fbUser.uid,
      email: fbUser.email || '',
      displayName,
      authProvider,
      emailVerified: fbUser.emailVerified || authProvider === 'google',
      onboardingCompleted,
      createdAt: fbUser.metadata.creationTime || new Date().toISOString(),
    },
    preferences: {
      id: 0,
      userId: 0,
      baseCurrency: prefSource.baseCurrency || 'INR',
      preferredCurrency: prefSource.preferredCurrency || prefSource.baseCurrency || 'INR',
      notifyLowBalance: prefSource.notifyLowBalance ?? true,
      notifyHighBalance: prefSource.notifyHighBalance ?? true,
      notifyBudgetNear: prefSource.notifyBudgetNear ?? true,
      notifyBudgetExceeded: prefSource.notifyBudgetExceeded ?? true,
      notifyUpcomingPayments: prefSource.notifyUpcomingPayments ?? true,
      notifyRecurring: prefSource.notifyRecurring ?? true,
      notifySavingsMilestones: prefSource.notifySavingsMilestones ?? true,
      notifySummaries: prefSource.notifySummaries ?? true,
      biometricLockEnabled: prefSource.biometricLockEnabled ?? false,
    },
  };
}

export interface OnboardingPayload {
  displayName: string;
  baseCurrency: string;
  preferredCurrency: string;
  biometricLockEnabled: boolean;
  notifications: {
    notifyLowBalance: boolean;
    notifyHighBalance: boolean;
    notifyBudgetNear: boolean;
    notifyBudgetExceeded: boolean;
    notifyUpcomingPayments: boolean;
    notifyRecurring: boolean;
    notifySavingsMilestones: boolean;
    notifySummaries: boolean;
  };
  initialAccount?: {
    name: string;
    type: 'wallet' | 'bank' | 'custom';
    currency: string;
    initialBalance: number;
  };
}

export interface PreferencesPayload {
  displayName: string;
  baseCurrency: string;
  preferredCurrency: string;
  notifyLowBalance: boolean;
  notifyHighBalance: boolean;
  notifyBudgetNear: boolean;
  notifyBudgetExceeded: boolean;
  notifyUpcomingPayments: boolean;
  notifyRecurring: boolean;
  notifySavingsMilestones: boolean;
  notifySummaries: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  preferences: UserPreferences | null;
  passkeys: PasskeyItem[];
  currencies: CurrencyRate[];
  loading: boolean;
  isLocked: boolean;
  unlockWithPasskey: () => Promise<boolean>;
  bypassLockForSession: () => void;
  refreshSession: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    acceptedTerms: boolean;
    acceptedPrivacy: boolean;
  }) => Promise<{ ok: boolean; error?: string; previewToken?: string; emailSent?: boolean }>;
  loginWithGooglePopup: () => Promise<{ ok: boolean; error?: string }>;
  loginWithPasskey: (email?: string) => Promise<{ ok: boolean; error?: string }>;
  forgotPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  confirmPasswordResetCode: (
    oobCode: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyEmailCode: (oobCode: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerification: () => Promise<{ ok: boolean; error?: string }>;
  refreshFirebaseEmailStatus: () => Promise<boolean>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  completeOnboarding: (payload: OnboardingPayload) => Promise<{ ok: boolean; error?: string }>;
  savePreferences: (payload: PreferencesPayload) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyRate[]>(FALLBACK_CURRENCIES);
  const [loading, setLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const mountedRef = useRef(true);

  const applySessionData = useCallback(
    (data: {
      user: UserProfile;
      preferences: UserPreferences;
      passkeys?: PasskeyItem[];
      currencies?: CurrencyRate[];
      sessionToken?: string;
    }) => {
      if (!mountedRef.current) return;
      if (data.sessionToken) {
        setInMemorySessionToken(data.sessionToken);
      }
      if (data.user.uid) {
        writeCachedProfile(data.user.uid, {
          displayName: data.user.displayName,
          onboardingCompleted: data.user.onboardingCompleted,
          preferences: data.preferences,
        });
      }
      setUser(data.user);
      setPreferences(data.preferences);
      setPasskeys(data.passkeys ?? []);
      if (data.currencies && data.currencies.length > 0) {
        setCurrencies(data.currencies);
      }
    },
    [],
  );

  const syncBackendProfileIfAvailable = useCallback(
    async (fbUser: FirebaseUser): Promise<boolean> => {
      try {
        const resp = await authFetch('/api/auth/me');
        if (!resp.ok || !isJsonResponse(resp)) {
          return false;
        }
        const data = await resp.json();
        if (data && data.user && data.user.uid === fbUser.uid) {
          applySessionData({
            ...data,
            user: {
              ...data.user,
              emailVerified: Boolean(data.user.emailVerified || fbUser.emailVerified),
            },
          });
          return true;
        }
      } catch {
        // Static/serverless deployment (e.g. Vercel) without Express backend — preserve Firebase state
      }
      return false;
    },
    [applySessionData],
  );

  const hydrateFromFirebaseUser = useCallback(
    async (fbUser: FirebaseUser | null) => {
      if (!mountedRef.current) return;

      if (!fbUser) {
        setUser(null);
        setPreferences(null);
        setPasskeys([]);
        setLoading(false);
        return;
      }

      const fallback = buildFirebaseSessionState(fbUser);
      setUser((prev) => {
        if (prev && prev.uid === fbUser.uid) {
          return {
            ...fallback.user,
            id: prev.id || fallback.user.id,
            displayName: prev.displayName || fallback.user.displayName,
            onboardingCompleted: prev.onboardingCompleted || fallback.user.onboardingCompleted,
            emailVerified: fallback.user.emailVerified || prev.emailVerified,
          };
        }
        return fallback.user;
      });
      setPreferences((prev) => (prev ? prev : fallback.preferences));

      await syncBackendProfileIfAvailable(fbUser);
      if (mountedRef.current) {
        setLoading(false);
      }
    },
    [syncBackendProfileIfAvailable],
  );

  const refreshSession = useCallback(async () => {
    await auth.authStateReady();
    const fbUser = auth.currentUser;
    if (fbUser) {
      await hydrateFromFirebaseUser(fbUser);
    } else if (mountedRef.current) {
      setUser(null);
      setPreferences(null);
      setPasskeys([]);
      setLoading(false);
    }
  }, [hydrateFromFirebaseUser]);

  useEffect(() => {
    mountedRef.current = true;
    let unsub: (() => void) | undefined;

    const init = async () => {
      try {
        await ensureAuthPersistence();
        await resolveGoogleRedirect().catch(() => null);
        await auth.authStateReady();
        if (!mountedRef.current) return;
        await hydrateFromFirebaseUser(auth.currentUser);
      } catch {
        if (mountedRef.current) {
          setLoading(false);
        }
      }

      if (!mountedRef.current) return;
      unsub = onAuthStateChanged(auth, async (fbUser) => {
        if (!mountedRef.current) return;
        await hydrateFromFirebaseUser(fbUser);
      });
    };

    init();

    return () => {
      mountedRef.current = false;
      if (unsub) unsub();
    };
  }, [hydrateFromFirebaseUser]);

  const loginWithEmail = async (email: string, password: string) => {
    try {
      setInMemorySessionToken(null);
      const cred = await signInWithEmail(email, password);
      const session = buildFirebaseSessionState(cred.user);
      setUser(session.user);
      setPreferences(session.preferences);
      setIsLocked(false);
      await syncBackendProfileIfAvailable(cred.user);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err, 'Sign in failed.') };
    }
  };

  const registerWithEmail = async (params: {
    email: string;
    password: string;
    displayName: string;
    acceptedTerms: boolean;
    acceptedPrivacy: boolean;
  }) => {
    try {
      if (!params.acceptedTerms || !params.acceptedPrivacy) {
        return {
          ok: false,
          error: 'Please accept both the Terms of Service and Privacy Policy to continue.',
        };
      }
      if (params.password.length < 8) {
        return { ok: false, error: 'Password must be at least 8 characters long.' };
      }

      setInMemorySessionToken(null);
      const cred = await registerWithEmailPassword(
        params.email,
        params.password,
        params.displayName,
      );
      const cleanName = params.displayName.trim() || params.email.trim().split('@')[0];
      writeCachedProfile(cred.user.uid, {
        displayName: cleanName,
        onboardingCompleted: false,
      });

      const session = buildFirebaseSessionState(cred.user, {
        displayName: cleanName,
        onboardingCompleted: false,
      });
      setUser(session.user);
      setPreferences(session.preferences);
      setIsLocked(false);
      await syncBackendProfileIfAvailable(cred.user);

      return {
        ok: true,
        emailSent: true,
      };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err, 'Registration failed.') };
    }
  };

  const loginWithGooglePopup = async () => {
    try {
      setInMemorySessionToken(null);
      const cred = await signInWithGoogle();
      if (!cred) {
        // Fallback redirect flow initiated
        return { ok: true };
      }
      const session = buildFirebaseSessionState(cred.user);
      setUser(session.user);
      setPreferences(session.preferences);
      setIsLocked(false);
      await syncBackendProfileIfAvailable(cred.user);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Google sign-in was cancelled or blocked.'),
      };
    }
  };

  const forgotPassword = async (email: string) => {
    try {
      await sendPasswordReset(email);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Unable to send password reset email.'),
      };
    }
  };

  const confirmPasswordResetCode = async (oobCode: string, newPassword: string) => {
    try {
      await confirmResetCode(oobCode, newPassword);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Unable to update password with this reset code.'),
      };
    }
  };

  const verifyEmailCode = async (oobCode: string) => {
    try {
      await verifyEmailActionCode(oobCode);
      if (auth.currentUser) {
        await hydrateFromFirebaseUser(auth.currentUser);
      }
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Unable to verify email with this code.'),
      };
    }
  };

  const resendVerification = async () => {
    try {
      await resendVerificationEmail();
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Failed to send verification email.'),
      };
    }
  };

  const refreshFirebaseEmailStatus = async () => {
    try {
      const updated = await reloadFirebaseUser();
      if (updated) {
        await hydrateFromFirebaseUser(updated);
        return updated.emailVerified;
      }
      return false;
    } catch {
      return false;
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      if (newPassword.length < 8) {
        return { ok: false, error: 'New password must be at least 8 characters.' };
      }
      await changeFirebasePassword(currentPassword, newPassword);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Could not update password.'),
      };
    }
  };

  const completeOnboarding = async (payload: OnboardingPayload) => {
    const fbUser = auth.currentUser;
    const cleanName =
      payload.displayName.trim() ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      'Planner';

    try {
      await updateFirebaseProfile(cleanName).catch(() => {});

      const nextPrefs: Partial<UserPreferences> = {
        baseCurrency: payload.baseCurrency,
        preferredCurrency: payload.preferredCurrency,
        biometricLockEnabled: payload.biometricLockEnabled,
        ...payload.notifications,
      };

      if (fbUser) {
        writeCachedProfile(fbUser.uid, {
          displayName: cleanName,
          onboardingCompleted: true,
          preferences: nextPrefs,
        });
      }

      try {
        const resp = await authFetch('/api/auth/onboarding', {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            displayName: cleanName,
          }),
        });
        if (resp.ok && isJsonResponse(resp)) {
          const data = await resp.json();
          if (data?.user) {
            applySessionData(data);
            return { ok: true };
          }
        }
      } catch {
        // Express backend not present (Vercel static deployment); proceed with Firebase local state
      }

      if (fbUser) {
        const session = buildFirebaseSessionState(fbUser, {
          displayName: cleanName,
          onboardingCompleted: true,
          preferences: nextPrefs,
        });
        setUser(session.user);
        setPreferences(session.preferences);
      } else if (user && preferences) {
        setUser({ ...user, displayName: cleanName, onboardingCompleted: true });
        setPreferences({ ...preferences, ...nextPrefs });
      }
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: mapFirebaseAuthError(err, 'Could not complete initial setup.'),
      };
    }
  };

  const savePreferences = async (payload: PreferencesPayload) => {
    const fbUser = auth.currentUser;
    const cleanName = payload.displayName.trim() || user?.displayName || 'Planner';

    try {
      await updateFirebaseProfile(cleanName).catch(() => {});

      const nextPrefs: Partial<UserPreferences> = {
        baseCurrency: payload.baseCurrency,
        preferredCurrency: payload.preferredCurrency,
        notifyLowBalance: payload.notifyLowBalance,
        notifyHighBalance: payload.notifyHighBalance,
        notifyBudgetNear: payload.notifyBudgetNear,
        notifyBudgetExceeded: payload.notifyBudgetExceeded,
        notifyUpcomingPayments: payload.notifyUpcomingPayments,
        notifyRecurring: payload.notifyRecurring,
        notifySavingsMilestones: payload.notifySavingsMilestones,
        notifySummaries: payload.notifySummaries,
      };

      if (fbUser) {
        writeCachedProfile(fbUser.uid, {
          displayName: cleanName,
          preferences: nextPrefs,
        });
      }

      try {
        const resp = await authFetch('/api/preferences', {
          method: 'PATCH',
          body: JSON.stringify({
            ...payload,
            displayName: cleanName,
          }),
        });
        if (resp.ok && isJsonResponse(resp)) {
          await refreshSession();
          return { ok: true };
        }
      } catch {
        // Static deployment fallback
      }

      if (user) {
        setUser({ ...user, displayName: cleanName });
      }
      if (preferences) {
        setPreferences({ ...preferences, ...nextPrefs });
      }
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: mapFirebaseAuthError(err, 'Failed to save preferences.') };
    }
  };

  const loginWithPasskey = async (email?: string) => {
    try {
      if (!window.PublicKeyCredential) {
        return { ok: false, error: 'WebAuthn passkeys are not supported in this browser.' };
      }
      const optResp = await fetch('/api/auth/passkey/auth-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email: email || '' }),
      });
      if (!isJsonResponse(optResp)) {
        return {
          ok: false,
          error: 'Passkey sign-in requires the backend server. Please sign in with Google or email.',
        };
      }
      const opts = await optResp.json();
      if (!optResp.ok) {
        return { ok: false, error: opts.error || 'Unable to start passkey sign-in.' };
      }

      const challengeBytes = Uint8Array.from(
        atob(opts.challenge.replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0),
      );

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          userVerification: 'preferred',
          allowCredentials: (opts.allowCredentialIds || []).map((id: string) => ({
            type: 'public-key' as const,
            id: Uint8Array.from(atob(id.replace(/-/g, '+').replace(/_/g, '/')), (c) =>
              c.charCodeAt(0),
            ),
          })),
        },
      })) as PublicKeyCredential | null;

      if (!assertion) {
        return { ok: false, error: 'Passkey verification cancelled.' };
      }

      const verifyResp = await fetch('/api/auth/passkey/auth-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify({
          challenge: opts.challenge,
          credentialId: assertion.id,
        }),
      });
      if (!isJsonResponse(verifyResp)) {
        return { ok: false, error: 'Passkey verification endpoint unavailable.' };
      }
      const verifyData = await verifyResp.json();
      if (!verifyResp.ok) {
        return { ok: false, error: verifyData.error || 'Passkey verification failed.' };
      }

      applySessionData(verifyData);
      setIsLocked(false);
      return { ok: true };
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Passkey authentication unavailable in this context.';
      return { ok: false, error: msg };
    }
  };

  const unlockWithPasskey = async () => {
    if (!user) return false;
    const res = await loginWithPasskey(user.email);
    if (res.ok) {
      setIsLocked(false);
      return true;
    }
    return false;
  };

  const bypassLockForSession = () => {
    setIsLocked(false);
  };

  const logout = async () => {
    setInMemorySessionToken(null);
    await signOutFirebase();
    setUser(null);
    setPreferences(null);
    setPasskeys([]);
    setIsLocked(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        preferences,
        passkeys,
        currencies,
        loading,
        isLocked,
        unlockWithPasskey,
        bypassLockForSession,
        refreshSession,
        loginWithEmail,
        registerWithEmail,
        loginWithGooglePopup,
        loginWithPasskey,
        forgotPassword,
        confirmPasswordResetCode,
        verifyEmailCode,
        resendVerification,
        refreshFirebaseEmailStatus,
        changePassword,
        completeOnboarding,
        savePreferences,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
