import { create } from 'zustand';
import {
  onAuthStateChanged,
  onIdTokenChanged,
  type User,
} from 'firebase/auth';

import {
  completeEmailSignInFromCode,
  firebaseLogout,
  getFirebaseAuth,
  getIdToken,
  isFirebaseClientConfigured,
  readEmailForSignIn,
  sendEmailSignInLink,
  signInWithGoogle,
} from '@/lib/firebase';
import { apiClient } from '@/services/api/client';
import type { UserProfile } from '@/types/user';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  authModalOpen: boolean;
}

interface AuthActions {
  initialize: () => () => void;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  loginWithGoogle: () => Promise<void>;
  sendEmailCode: (email: string) => Promise<void>;
  verifyEmailCode: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
}

export type AuthStore = AuthState & AuthActions;

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  profile: null,
  loading: false,
  initialized: false,
  error: null,
  authModalOpen: false,

  initialize: () => {
    if (!isFirebaseClientConfigured()) {
      set({ initialized: true });
      return () => undefined;
    }

    const auth = getFirebaseAuth();
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      set({ user, loading: false });
      if (user) {
        await get().refreshProfile();
      } else {
        set({ profile: null });
      }
      set({ initialized: true });
    });

    const unsubToken = onIdTokenChanged(auth, () => {
      // Token refresh handled automatically by Firebase SDK
    });

    set({ loading: true });
    return () => {
      unsubAuth();
      unsubToken();
    };
  },

  openAuthModal: () => set({ authModalOpen: true, error: null }),
  closeAuthModal: () => set({ authModalOpen: false, error: null }),

  loginWithGoogle: async () => {
    set({ loading: true, error: null });
    try {
      await signInWithGoogle();
      set({ authModalOpen: false });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Google sign-in failed' });
    } finally {
      set({ loading: false });
    }
  },

  sendEmailCode: async (email: string) => {
    set({ loading: true, error: null });
    try {
      await sendEmailSignInLink(email.trim());
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to send verification email' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },

  verifyEmailCode: async (email: string, code: string) => {
    set({ loading: true, error: null });
    try {
      const resolvedEmail = email.trim() || readEmailForSignIn() || '';
      if (!resolvedEmail) throw new Error('Email is required');
      await completeEmailSignInFromCode(resolvedEmail, code.trim());
      set({ authModalOpen: false });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Invalid verification code' });
      throw err;
    } finally {
      set({ loading: false });
    }
  },

  logout: async () => {
    set({ loading: true, error: null });
    try {
      await firebaseLogout();
      set({ profile: null, user: null });
    } finally {
      set({ loading: false });
    }
  },

  refreshProfile: async () => {
    try {
      const profile = await apiClient.getMe();
      set({ profile });
    } catch {
      set({ profile: null });
    }
  },

  getToken: async (forceRefresh = false) => {
    if (!isFirebaseClientConfigured()) return null;
    return getIdToken(forceRefresh);
  },
}));
