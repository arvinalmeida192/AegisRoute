import type { DecodedIdToken } from 'firebase-admin/auth';

import { getFirebaseAuth, isFirebaseConfigured, initFirebaseAdmin } from '../config/firebase.js';
import { normalizeUserRole, type UserRole } from '../types/user.js';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  role: UserRole;
  token: DecodedIdToken;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!isFirebaseConfigured()) {
    initFirebaseAdmin();
  }
  const auth = getFirebaseAuth();
  const decoded = await auth.verifyIdToken(idToken, true);
  const role = normalizeUserRole((decoded as Record<string, unknown>)['role']);

  return {
    uid: decoded.uid,
    email: decoded.email ?? null,
    role,
    token: decoded,
  };
}
