import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

// Complete any pending redirect sign-in silently on load
getRedirectResult(auth).catch(() => undefined);

export const signInWithGoogle = async () => {
  try {
    return await signInWithPopup(auth, googleAuthProvider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, googleAuthProvider);
      return null;
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${window.location.hostname}" is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
      );
    }
    throw err;
  }
};

export const logOut = () => signOut(auth);

const DEFAULT_REMOTE_API_URL =
  'https://ais-pre-lmxroinskxtzsehv5ek3ts-580461171693.asia-east1.run.app';

function resolveApiBaseUrl(): string {
  const explicit = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) {
      return DEFAULT_REMOTE_API_URL;
    }
  }
  return '';
}

const API_BASE_URL = resolveApiBaseUrl();

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(apiUrl(input), { ...init, headers });
}
