import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';

export type AuthenticatedRequest = Request & { authUser?: { uid: string } };

function adminAuth() {
  if (getApps().length) return getAuth();
  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
    return getAuth(initializeApp({ credential: cert({ projectId: FIREBASE_PROJECT_ID, clientEmail: FIREBASE_CLIENT_EMAIL, privateKey: FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') }), projectId: FIREBASE_PROJECT_ID }));
  }
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
    return getAuth(initializeApp({ credential: applicationDefault(), projectId: FIREBASE_PROJECT_ID }));
  }
  throw new Error('Firebase Admin credentials are not configured');
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authorization = req.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  if (process.env.NODE_ENV === 'test' && process.env.AUTH_TEST_MODE === 'true' && token === 'isolated-test-token') {
    req.authUser = { uid: 'isolated-test-user' };
    return next();
  }
  try {
    const decoded = await adminAuth().verifyIdToken(token);
    if (!decoded.uid) return res.status(401).json({ error: 'Invalid authentication token' });
    req.authUser = { uid: decoded.uid };
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}
