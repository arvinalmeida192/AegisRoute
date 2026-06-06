import { getFirestoreDb, isFirebaseConfigured } from '../../config/firebase.js';
import { normalizeUserRole, type UserProfile, type UserRole } from '../../types/user.js';

const COLLECTION = 'users';

export class UserProfileService {
  static async ensureProfile(input: {
    uid: string;
    email: string | null;
    role: UserRole;
  }): Promise<UserProfile> {
    if (!isFirebaseConfigured()) {
      const now = new Date().toISOString();
      return {
        id: input.uid,
        email: input.email ?? '',
        displayName: null,
        role: input.role,
        createdAt: now,
        updatedAt: now,
      };
    }

    const db = getFirestoreDb();
    const ref = db.collection(COLLECTION).doc(input.uid);
    const snap = await ref.get();
    const now = new Date().toISOString();

    if (!snap.exists) {
      const profile: UserProfile = {
        id: input.uid,
        email: input.email ?? '',
        displayName: null,
        role: input.role,
        createdAt: now,
        updatedAt: now,
      };
      await ref.set(profile);
      return profile;
    }

    const data = snap.data() as Partial<UserProfile>;
    // Token custom claims are authoritative — never trust client-writable Firestore role.
    const role = input.role;
    const profile: UserProfile = {
      id: input.uid,
      email: data.email ?? input.email ?? '',
      displayName: data.displayName ?? null,
      role,
      createdAt: data.createdAt ?? now,
      updatedAt: now,
    };
    await ref.set({ ...profile, updatedAt: now }, { merge: true });
    return profile;
  }

  static async getProfile(uid: string): Promise<UserProfile | null> {
    if (!isFirebaseConfigured()) return null;
    const snap = await getFirestoreDb().collection(COLLECTION).doc(uid).get();
    if (!snap.exists) return null;
    const data = snap.data() as UserProfile;
    // Stored role is informational; authorization uses token claims in middleware.
    return { ...data, role: normalizeUserRole(data.role) };
  }
}
