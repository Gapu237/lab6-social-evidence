import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebaseMocks = vi.hoisted(() => ({
  onAuthStateChanged: vi.fn(),
  unsubscribe: vi.fn(),
  auth: { currentUser: null },
}));

vi.mock('firebase/app', () => ({
  getApp: vi.fn(() => ({})),
  getApps: vi.fn(() => []),
  initializeApp: vi.fn(() => ({})),
}));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => firebaseMocks.auth),
  onAuthStateChanged: firebaseMocks.onAuthStateChanged,
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  getIdToken: vi.fn(),
}));

describe('Firebase auth observer lifecycle', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_FIREBASE_API_KEY', 'public-demo-key');
    vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'example.test');
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'lab6-test');
    vi.stubEnv('VITE_FIREBASE_APP_ID', 'app-test');
    firebaseMocks.onAuthStateChanged.mockReset().mockReturnValue(firebaseMocks.unsubscribe);
    firebaseMocks.unsubscribe.mockReset();
  });

  it('subscribes once for the observer lifetime and releases the Firebase listener once', async () => {
    const { observeAuth } = await import('./auth');
    const listener = vi.fn();
    const stop = observeAuth(listener);
    expect(firebaseMocks.onAuthStateChanged).toHaveBeenCalledTimes(1);
    const callback = firebaseMocks.onAuthStateChanged.mock.calls[0]?.[1];
    expect(callback).toBeTypeOf('function');
    callback?.({ uid: 'user-1', email: 'user@example.test' });
    expect(listener).toHaveBeenCalledWith({ uid: 'user-1', email: 'user@example.test' });
    stop();
    stop();
    expect(firebaseMocks.unsubscribe).toHaveBeenCalledTimes(1);
    expect(firebaseMocks.onAuthStateChanged).toHaveBeenCalledTimes(1);
  });
});
