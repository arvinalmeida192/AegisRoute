import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId,
  );
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseClientConfigured()) {
    throw new Error('Firebase client is not configured');
  }
  if (!app) {
    app = getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig);
  }
  return app;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
  }
  return auth;
}

const EMAIL_KEY = 'aegisroute.auth.email';

export function storeEmailForSignIn(email: string): void {
  window.localStorage.setItem(EMAIL_KEY, email);
}

export function readEmailForSignIn(): string | null {
  return window.localStorage.getItem(EMAIL_KEY);
}

export function clearEmailForSignIn(): void {
  window.localStorage.removeItem(EMAIL_KEY);
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(getFirebaseAuth(), provider);
}

export async function sendEmailSignInLink(email: string): Promise<void> {
  const actionCodeSettings = {
    url: `${window.location.origin}/auth/finish`,
    handleCodeInApp: true,
  };
  await sendSignInLinkToEmail(getFirebaseAuth(), email, actionCodeSettings);
  storeEmailForSignIn(email);
}

export async function completeEmailSignInFromLink(link: string, email: string): Promise<void> {
  if (!isSignInWithEmailLink(getFirebaseAuth(), link)) {
    throw new Error('Invalid sign-in link');
  }
  await signInWithEmailLink(getFirebaseAuth(), email, link);
  clearEmailForSignIn();
}

export async function completeEmailSignInFromCode(email: string, oobCode: string): Promise<void> {
  const apiKey = firebaseConfig.apiKey;
  if (!apiKey) throw new Error('Firebase API key missing');
  const link = `${window.location.origin}/auth/finish?apiKey=${encodeURIComponent(apiKey)}&oobCode=${encodeURIComponent(oobCode)}&mode=signIn&lang=en`;
  await completeEmailSignInFromLink(link, email);
}

export async function firebaseLogout(): Promise<void> {
  await signOut(getFirebaseAuth());
  clearEmailForSignIn();
}

export async function getIdToken(forceRefresh = false): Promise<string | null> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}
