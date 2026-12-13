import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { parseCookies, SESSION_COOKIE_NAME, verifySessionToken } from '../server/security.ts';
import { upsertGoogleUser } from '../server/seedUser.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  authProvider: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    let bearerToken = '';
    if (authHeader && authHeader.startsWith('Bearer ')) {
      bearerToken = authHeader.slice('Bearer '.length).trim();
    }

    // 1. Check custom server-signed session token (Bearer or HttpOnly cookie)
    let sessionToken = bearerToken.startsWith('slfp.v1.') ? bearerToken : '';
    let usedCookie = false;
    if (!sessionToken) {
      const cookies = parseCookies(req);
      if (cookies[SESSION_COOKIE_NAME]) {
        sessionToken = cookies[SESSION_COOKIE_NAME];
        usedCookie = true;
      }
    }

    if (sessionToken) {
      // CSRF protection for cookie-authenticated state-changing calls
      if (usedCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
        const hasRequestedWith = req.headers['x-requested-with'] === 'XMLHttpRequest';
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const originMatches =
          typeof origin === 'string' && typeof host === 'string' && origin.includes(host.split(',')[0].trim());
        if (!hasRequestedWith && !originMatches) {
          res.status(403).json({ error: 'Forbidden: Missing request verification header' });
          return;
        }
      }

      const payload = verifySessionToken(sessionToken);
      if (payload) {
        const found = await db.select().from(users).where(eq(users.id, payload.userId));
        if (found.length > 0) {
          const u = found[0];
          req.authUser = {
            id: u.id,
            uid: u.uid,
            email: u.email,
            displayName: u.displayName,
            authProvider: u.authProvider,
            emailVerified: u.emailVerified,
            onboardingCompleted: u.onboardingCompleted,
          };
          next();
          return;
        }
      }
    }

    // 2. Check Firebase ID token (Google OAuth or Firebase Email/Password)
    if (bearerToken && !bearerToken.startsWith('slfp.v1.')) {
      const decoded = await adminAuth.verifyIdToken(bearerToken);
      const email = decoded.email ?? '';
      if (!email) {
        res.status(401).json({ error: 'Unauthorized: Account email is required' });
        return;
      }
      const signInProvider = decoded.firebase?.sign_in_provider;
      const authProvider = signInProvider === 'password' ? 'password' : 'google';
      const user = await upsertGoogleUser(decoded.uid, email, decoded.name ?? '', {
        authProvider,
        emailVerified: Boolean(decoded.email_verified),
      });
      req.authUser = {
        id: user.id,
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        authProvider: user.authProvider,
        emailVerified: user.emailVerified,
        onboardingCompleted: user.onboardingCompleted,
      };
      next();
      return;
    }

    res.status(401).json({ error: 'Unauthorized: Authentication required' });
  } catch (error) {
    console.error('Authentication check failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
  }
};
