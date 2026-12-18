import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, type User } from 'firebase/auth';
import { getIdToken } from 'firebase/auth';
import { z } from 'zod';
import { subscribeWithCleanup } from './socialFeed';

const configSchema = z.object({ apiKey: z.string().min(1), authDomain: z.string().min(1), projectId: z.string().min(1), appId: z.string().min(1) });
const envConfig = configSchema.safeParse({ apiKey: import.meta.env.VITE_FIREBASE_API_KEY, authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID, appId: import.meta.env.VITE_FIREBASE_APP_ID });
export const auth = envConfig.success ? getAuth(getApps().length ? getApp() : initializeApp(envConfig.data)) : null;
export const isFirebaseConfigured = envConfig.success;
export type AuthAction = 'login' | 'register';
export const credentialsSchema = z.object({ email: z.string().trim().email(), password: z.string().min(8).max(128) });
export type Credentials = z.infer<typeof credentialsSchema>;
export type AuthUser = { uid: string; email: string | null };
const mapUser = (user: User | null): AuthUser | null => user ? { uid: user.uid, email: user.email } : null;
export const observeAuth = (listener: (user: AuthUser | null) => void): (() => void) => auth ? subscribeWithCleanup<User | null>((handler) => onAuthStateChanged(auth, handler), (user) => listener(mapUser(user))) : () => undefined;
export const getFirebaseIdToken = async (): Promise<string | null> => auth?.currentUser ? getIdToken(auth.currentUser) : null;
export const authenticate = async (action: AuthAction, input: unknown): Promise<AuthUser> => {
  const credentials = credentialsSchema.parse(input);
  if (!auth) throw new Error('Firebase is not configured. Local demo sign-in is available.');
  const result = action === 'login' ? await signInWithEmailAndPassword(auth, credentials.email, credentials.password) : await createUserWithEmailAndPassword(auth, credentials.email, credentials.password);
  return mapUser(result.user)!;
};
