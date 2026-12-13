import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  auth,
  authFetch,
  onAuthStateChanged,
  setInMemorySessionToken,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase.ts';
import type { CurrencyRate, PasskeyItem, UserPreferences, UserProfile } from '../types/finance.ts';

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
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);

  const applySessionData = useCallback(
    (data: {
      user: UserProfile;
      preferences: UserPreferences;
      passkeys?: PasskeyItem[];
      currencies?: CurrencyRate[];
      sessionToken?: string;
    }) => {
      if (data.sessionToken) {
        setInMemorySessionToken(data.sessionToken);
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

  const refreshSession = useCallback(async () => {
    try {
      const resp = await authFetch('/api/auth/me');
      if (resp.ok) {
        const data = await resp.json();
        applySessionData(data);
      } else {
        setUser(null);
        setPreferences(null);
        setPasskeys([]);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applySessionData]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      await auth.authStateReady();
      if (!mounted) return;
      await refreshSession();
    };
    init();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted) return;
      if (fbUser) {
        await refreshSession();
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [refreshSession]);

  const loginWithEmail = async (email: string, password: string) => {
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Sign in failed.' };
      }
      applySessionData(data);
      setIsLocked(false);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while signing in.' };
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
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify(params),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Registration failed.' };
      }
      applySessionData(data);
      setIsLocked(false);
      return {
        ok: true,
        previewToken: data.verification?.previewToken,
        emailSent: data.verification?.emailSent,
      };
    } catch {
      return { ok: false, error: 'Network error during registration.' };
    }
  };

  const loginWithGooglePopup = async () => {
    try {
      setInMemorySessionToken(null);
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      const resp = await fetch('/api/auth/google', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
      });
      const data = await resp.json();
      if (!resp.ok) {
        return { ok: false, error: data.error || 'Google authentication failed.' };
      }
      applySessionData(data);
      setIsLocked(false);
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.';
      return { ok: false, error: msg };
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
    await Promise.allSettled([
      signOutFirebase(),
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
      }),
    ]);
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
