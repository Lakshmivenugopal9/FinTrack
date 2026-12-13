import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  accounts,
  authTokens,
  currencyRates,
  passkeyCredentials,
  userPreferences,
  users,
} from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { ensureCurrencyRates, ensureUserBootstrap } from '../seedUser.ts';
import {
  clearSessionCookie,
  fromCents,
  generateRandomToken,
  hashPassword,
  sanitizeText,
  setSessionCookie,
  sha256Hex,
  signSessionToken,
  toCents,
  verifyPassword,
} from '../security.ts';

export const authRouter = Router();

async function dispatchOptionalEmail(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env['RESEND_API_KEY'];
  const from = process.env['EMAIL_FROM'];
  if (!apiKey || !from) {
    return false;
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    return resp.ok;
  } catch (error) {
    console.error('Outbound email dispatch error:', error);
    return false;
  }
}

function getAppBaseUrl(req: AuthRequest): string {
  if (process.env['APP_URL'] && process.env['APP_URL'].startsWith('http')) {
    return process.env['APP_URL'].replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

async function buildUserSessionPayload(userId: number) {
  await ensureUserBootstrap(userId);
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  const [prefs] = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId));
  const passkeys = await db
    .select({
      id: passkeyCredentials.id,
      credentialId: passkeyCredentials.credentialId,
      deviceName: passkeyCredentials.deviceName,
      createdAt: passkeyCredentials.createdAt,
    })
    .from(passkeyCredentials)
    .where(eq(passkeyCredentials.userId, userId));
  const rates = await db.select().from(currencyRates);

  return {
    user: {
      id: user.id,
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      authProvider: user.authProvider,
      emailVerified: user.emailVerified,
      onboardingCompleted: user.onboardingCompleted,
      createdAt: user.createdAt,
    },
    preferences: prefs,
    passkeys,
    currencies: rates,
  };
}

function issueAuthResponse(res: Response, user: { id: number; uid: string; email: string }) {
  const token = signSessionToken({
    userId: user.id,
    uid: user.uid,
    email: user.email,
  });
  setSessionCookie(res, token);
  return token;
}

authRouter.post('/register', async (req, res) => {
  try {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayName = sanitizeText(req.body?.displayName, 80);
    const acceptedTerms = req.body?.acceptedTerms === true;
    const acceptedPrivacy = req.body?.acceptedPrivacy === true;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      res.status(400).json({
        error: 'You must accept both the Terms of Service and Privacy Policy to register.',
      });
      return;
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const uid = `local:${crypto.randomUUID()}`;
    const now = new Date();

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        passwordHash,
        authProvider: 'password',
        emailVerified: false,
        displayName: displayName || email.split('@')[0],
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
      })
      .returning();

    const rawVerifyToken = generateRandomToken(24);
    await db.insert(authTokens).values({
      userId: created.id,
      type: 'email_verify',
      tokenHash: sha256Hex(rawVerifyToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${getAppBaseUrl(req)}/?verifyToken=${rawVerifyToken}`;
    const emailSent = await dispatchOptionalEmail(
      email,
      'Verify your Smart Financial Literacy & Budget Planner account',
      `<p>Welcome! Click below to verify your email address:</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
    );

    const sessionToken = issueAuthResponse(res, created);
    const payload = await buildUserSessionPayload(created.id);

    res.status(201).json({
      ...payload,
      sessionToken,
      verification: {
        emailSent,
        previewToken: emailSent ? undefined : rawVerifyToken,
      },
    });
  } catch (error) {
    console.error('Registration failed:', error);
    res.status(500).json({ error: 'Unable to complete registration. Please try again.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const found = await db.select().from(users).where(eq(users.email, email));
    if (found.length === 0 || !found[0].passwordHash) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifyPassword(password, found[0].passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const sessionToken = issueAuthResponse(res, found[0]);
    const payload = await buildUserSessionPayload(found[0].id);

    res.json({
      ...payload,
      sessionToken,
    });
  } catch (error) {
    console.error('Login failed:', error);
    res.status(500).json({ error: 'Unable to sign in. Please try again.' });
  }
});

authRouter.post('/google', requireAuth, async (req: AuthRequest, res) => {
  try {
    const payload = await buildUserSessionPayload(req.authUser!.id);
    res.json(payload);
  } catch (error) {
    console.error('Google sync failed:', error);
    res.status(500).json({ error: 'Unable to sync Google account.' });
  }
});

authRouter.post('/verify-email', async (req, res) => {
  try {
    const rawToken = sanitizeText(req.body?.token, 128);
    if (!rawToken) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'email_verify'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      );

    if (rows.length === 0 || !rows[0].userId) {
      res.status(400).json({ error: 'Verification link is invalid or has expired.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(eq(authTokens.id, rows[0].id));
      await tx
        .update(users)
        .set({ emailVerified: true, updatedAt: new Date() })
        .where(eq(users.id, rows[0].userId!));
    });

    res.json({ verified: true, message: 'Email verified successfully.' });
  } catch (error) {
    console.error('Email verification failed:', error);
    res.status(500).json({ error: 'Unable to verify email.' });
  }
});

authRouter.post('/resend-verification', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const rawVerifyToken = generateRandomToken(24);
    await db.insert(authTokens).values({
      userId,
      type: 'email_verify',
      tokenHash: sha256Hex(rawVerifyToken),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${getAppBaseUrl(req)}/?verifyToken=${rawVerifyToken}`;
    const emailSent = await dispatchOptionalEmail(
      req.authUser!.email,
      'Verify your Smart Financial Literacy & Budget Planner email',
      `<p>Click below to verify your email address:</p><p><a href="${verifyUrl}">Verify Email</a></p>`,
    );

    res.json({
      emailSent,
      previewToken: emailSent ? undefined : rawVerifyToken,
    });
  } catch (error) {
    console.error('Resend verification failed:', error);
    res.status(500).json({ error: 'Failed to generate verification link.' });
  }
});

authRouter.post('/forgot-password', async (req, res) => {
  try {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Please enter your account email address.' });
      return;
    }

    const found = await db.select().from(users).where(eq(users.email, email));
    if (found.length === 0) {
      // Do not leak user existence in generic message
      res.json({
        requested: true,
        emailSent: false,
        message: 'If an account matches that email, reset instructions have been prepared.',
      });
      return;
    }

    const rawResetToken = generateRandomToken(24);
    await db.insert(authTokens).values({
      userId: found[0].id,
      type: 'password_reset',
      tokenHash: sha256Hex(rawResetToken),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    const resetUrl = `${getAppBaseUrl(req)}/?resetToken=${rawResetToken}`;
    const emailSent = await dispatchOptionalEmail(
      email,
      'Reset your password — Smart Financial Literacy & Budget Planner',
      `<p>Use this link within 30 minutes to reset your password:</p><p><a href="${resetUrl}">Reset Password</a></p>`,
    );

    res.json({
      requested: true,
      emailSent,
      previewToken: emailSent ? undefined : rawResetToken,
      message: emailSent
        ? 'Password reset instructions sent to your email.'
        : 'Email provider is not configured in environment variables; use the verified reset token below.',
    });
  } catch (error) {
    console.error('Forgot password failed:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

authRouter.post('/reset-password', async (req, res) => {
  try {
    const rawToken = sanitizeText(req.body?.token, 128);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!rawToken || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset token and a password of at least 8 characters are required.' });
      return;
    }

    const tokenHash = sha256Hex(rawToken);
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'password_reset'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      );

    if (rows.length === 0 || !rows[0].userId) {
      res.status(400).json({ error: 'Password reset link is invalid or has expired.' });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    await db.transaction(async (tx) => {
      await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(eq(authTokens.id, rows[0].id));
      await tx
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, rows[0].userId!));
    });

    res.json({ reset: true, message: 'Password updated successfully. You can now sign in.' });
  } catch (error) {
    console.error('Reset password failed:', error);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureCurrencyRates();
    const payload = await buildUserSessionPayload(req.authUser!.id);
    res.json(payload);
  } catch (error) {
    console.error('Fetch current user failed:', error);
    res.status(500).json({ error: 'Unable to load account profile.' });
  }
});

authRouter.post('/onboarding', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const displayName = sanitizeText(req.body?.displayName, 80);
    const baseCurrency = sanitizeText(req.body?.baseCurrency, 8).toUpperCase() || 'INR';
    const preferredCurrency = sanitizeText(req.body?.preferredCurrency, 8).toUpperCase() || baseCurrency;
    const biometricLockEnabled = Boolean(req.body?.biometricLockEnabled);
    const notificationsCfg = req.body?.notifications || {};
    const initialAccount = req.body?.initialAccount;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          displayName: displayName || req.authUser!.displayName,
          onboardingCompleted: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));

      await tx
        .update(userPreferences)
        .set({
          baseCurrency,
          preferredCurrency,
          biometricLockEnabled,
          notifyLowBalance: notificationsCfg.notifyLowBalance ?? true,
          notifyHighBalance: notificationsCfg.notifyHighBalance ?? true,
          notifyBudgetNear: notificationsCfg.notifyBudgetNear ?? true,
          notifyBudgetExceeded: notificationsCfg.notifyBudgetExceeded ?? true,
          notifyUpcomingPayments: notificationsCfg.notifyUpcomingPayments ?? true,
          notifyRecurring: notificationsCfg.notifyRecurring ?? true,
          notifySavingsMilestones: notificationsCfg.notifySavingsMilestones ?? true,
          notifySummaries: notificationsCfg.notifySummaries ?? true,
          updatedAt: new Date(),
        })
        .where(eq(userPreferences.userId, userId));

      if (initialAccount && sanitizeText(initialAccount.name, 80)) {
        const initBal = Number(initialAccount.initialBalance ?? 0);
        const balStr = fromCents(toCents(Number.isFinite(initBal) ? initBal : 0));
        const accType = ['wallet', 'bank', 'custom'].includes(initialAccount.type)
          ? initialAccount.type
          : 'wallet';
        await tx.insert(accounts).values({
          userId,
          name: sanitizeText(initialAccount.name, 80),
          type: accType,
          currency: sanitizeText(initialAccount.currency, 8).toUpperCase() || baseCurrency,
          initialBalance: balStr,
          currentBalance: balStr,
          description: sanitizeText(initialAccount.description, 200),
          color: accType === 'wallet' ? '#0F172A' : '#16A34A',
        });
      }
    });

    const payload = await buildUserSessionPayload(userId);
    res.json(payload);
  } catch (error) {
    console.error('Onboarding failed:', error);
    res.status(500).json({ error: 'Unable to save setup preferences.' });
  }
});

authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (user.passwordHash) {
      const ok = await verifyPassword(currentPassword, user.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const passwordHash = await hashPassword(newPassword);
    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));
    res.json({ updated: true });
  } catch (error) {
    console.error('Change password failed:', error);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

// WebAuthn Passkey Registration & Verification (public key credential metadata only)
authRouter.post('/passkey/register-options', requireAuth, async (req: AuthRequest, res) => {
  try {
    const challenge = generateRandomToken(32);
    await db.insert(authTokens).values({
      userId: req.authUser!.id,
      type: 'webauthn_challenge',
      tokenHash: sha256Hex(challenge),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    res.json({
      challenge,
      user: {
        id: req.authUser!.uid,
        name: req.authUser!.email,
        displayName: req.authUser!.displayName || req.authUser!.email,
      },
    });
  } catch (error) {
    console.error('Passkey register options failed:', error);
    res.status(500).json({ error: 'Unable to initialize passkey registration.' });
  }
});

authRouter.post('/passkey/register-verify', requireAuth, async (req: AuthRequest, res) => {
  try {
    const challenge = sanitizeText(req.body?.challenge, 200);
    const credentialId = sanitizeText(req.body?.credentialId, 500);
    const publicKey = sanitizeText(req.body?.publicKey, 2000);
    const deviceName = sanitizeText(req.body?.deviceName, 80) || 'Device Biometric Passkey';

    if (!challenge || !credentialId || !publicKey) {
      res.status(400).json({ error: 'Incomplete passkey credential metadata.' });
      return;
    }

    const tokenHash = sha256Hex(challenge);
    const rows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.userId, req.authUser!.id),
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'webauthn_challenge'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      );
    if (rows.length === 0) {
      res.status(400).json({ error: 'Passkey challenge expired. Please try again.' });
      return;
    }

    await db.transaction(async (tx) => {
      await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, rows[0].id));
      await tx.insert(passkeyCredentials).values({
        userId: req.authUser!.id,
        credentialId,
        publicKey,
        deviceName,
      });
      await tx
        .update(userPreferences)
        .set({ biometricLockEnabled: true, updatedAt: new Date() })
        .where(eq(userPreferences.userId, req.authUser!.id));
    });

    const passkeys = await db
      .select({
        id: passkeyCredentials.id,
        credentialId: passkeyCredentials.credentialId,
        deviceName: passkeyCredentials.deviceName,
        createdAt: passkeyCredentials.createdAt,
      })
      .from(passkeyCredentials)
      .where(eq(passkeyCredentials.userId, req.authUser!.id));

    res.json({ passkeys });
  } catch (error) {
    console.error('Passkey save failed:', error);
    res.status(500).json({ error: 'Unable to save passkey credential.' });
  }
});

authRouter.post('/passkey/auth-options', async (req, res) => {
  try {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const challenge = generateRandomToken(32);
    let allowCredentialIds: string[] = [];

    if (email) {
      const [user] = await db.select().from(users).where(eq(users.email, email));
      if (user) {
        const creds = await db
          .select({ credentialId: passkeyCredentials.credentialId })
          .from(passkeyCredentials)
          .where(eq(passkeyCredentials.userId, user.id));
        allowCredentialIds = creds.map((c) => c.credentialId);
      }
    }

    await db.insert(authTokens).values({
      userId: null,
      type: 'webauthn_challenge',
      tokenHash: sha256Hex(challenge),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    });

    res.json({ challenge, allowCredentialIds });
  } catch (error) {
    console.error('Passkey auth options failed:', error);
    res.status(500).json({ error: 'Unable to start passkey authentication.' });
  }
});

authRouter.post('/passkey/auth-verify', async (req, res) => {
  try {
    const challenge = sanitizeText(req.body?.challenge, 200);
    const credentialId = sanitizeText(req.body?.credentialId, 500);
    if (!challenge || !credentialId) {
      res.status(400).json({ error: 'Challenge and credentialId are required.' });
      return;
    }

    const tokenHash = sha256Hex(challenge);
    const challengeRows = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.type, 'webauthn_challenge'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, new Date()),
        ),
      );
    if (challengeRows.length === 0) {
      res.status(401).json({ error: 'Passkey challenge expired.' });
      return;
    }

    const credRows = await db
      .select()
      .from(passkeyCredentials)
      .where(eq(passkeyCredentials.credentialId, credentialId));
    if (credRows.length === 0) {
      res.status(401).json({ error: 'Unrecognized passkey credential.' });
      return;
    }

    const cred = credRows[0];
    const [user] = await db.select().from(users).where(eq(users.id, cred.userId));
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }

    await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(eq(authTokens.id, challengeRows[0].id));

    const sessionToken = issueAuthResponse(res, user);
    const payload = await buildUserSessionPayload(user.id);
    res.json({ ...payload, sessionToken });
  } catch (error) {
    console.error('Passkey login failed:', error);
    res.status(500).json({ error: 'Unable to authenticate with passkey.' });
  }
});

authRouter.delete('/passkey/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    await db
      .delete(passkeyCredentials)
      .where(and(eq(passkeyCredentials.id, id), eq(passkeyCredentials.userId, req.authUser!.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete passkey failed:', error);
    res.status(500).json({ error: 'Unable to remove passkey.' });
  }
});
