import { randomUUID } from 'crypto';

import { getFirestoreDb, isFirebaseConfigured } from '../../config/firebase.js';
import type { RecentSearch } from '../../types/user.js';
import { sanitizeAddress, sanitizeLabel } from '../../utils/sanitize.js';

const COLLECTION = 'recent_searches';
const MAX_RECENT = 20;

export class RecentSearchesService {
  static async list(userId: string): Promise<RecentSearch[]> {
    if (!isFirebaseConfigured()) return [];
    const snap = await getFirestoreDb()
      .collection(COLLECTION)
      .where('userId', '==', userId)
      .orderBy('searchedAt', 'desc')
      .limit(MAX_RECENT)
      .get();
    return snap.docs.map((doc) => doc.data() as RecentSearch);
  }

  static async record(userId: string, input: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }): Promise<RecentSearch> {
    const label = sanitizeLabel(input.label);
    const address = sanitizeAddress(input.address);
    const now = new Date().toISOString();

    if (!isFirebaseConfigured()) {
      return {
        id: randomUUID(),
        userId,
        label,
        address,
        latitude: input.latitude,
        longitude: input.longitude,
        searchedAt: now,
      };
    }

    const db = getFirestoreDb();
    const existing = await db
      .collection(COLLECTION)
      .where('userId', '==', userId)
      .where('label', '==', label)
      .limit(1)
      .get();

    if (!existing.empty) {
      const doc = existing.docs[0]!;
      const current = doc.data() as RecentSearch;
      const updated: RecentSearch = {
        ...current,
        address,
        latitude: input.latitude,
        longitude: input.longitude,
        searchedAt: now,
      };
      await doc.ref.set(updated);
      await this.trim(userId);
      return updated;
    }

    const entry: RecentSearch = {
      id: randomUUID(),
      userId,
      label,
      address,
      latitude: input.latitude,
      longitude: input.longitude,
      searchedAt: now,
    };
    await db.collection(COLLECTION).doc(entry.id).set(entry);
    await this.trim(userId);
    return entry;
  }

  private static async trim(userId: string): Promise<void> {
    const snap = await getFirestoreDb()
      .collection(COLLECTION)
      .where('userId', '==', userId)
      .orderBy('searchedAt', 'desc')
      .get();

    const docs = snap.docs.slice(MAX_RECENT);
    await Promise.all(docs.map((d) => d.ref.delete()));
  }
}
