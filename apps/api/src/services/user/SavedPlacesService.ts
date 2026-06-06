import { randomUUID } from 'crypto';

import { getFirestoreDb, isFirebaseConfigured } from '../../config/firebase.js';
import type { SavedPlace } from '../../types/user.js';
import { sanitizeAddress, sanitizeLabel } from '../../utils/sanitize.js';

const COLLECTION = 'saved_places';
const MAX_SAVED_PLACES = 100;

export class SavedPlacesService {
  static async list(userId: string, query?: string): Promise<SavedPlace[]> {
    if (!isFirebaseConfigured()) return [];
    const snap = await getFirestoreDb()
      .collection(COLLECTION)
      .where('userId', '==', userId)
      .orderBy('updatedAt', 'desc')
      .limit(MAX_SAVED_PLACES)
      .get();

    let items = snap.docs.map((doc) => doc.data() as SavedPlace);
    if (query?.trim()) {
      const q = query.trim().toLowerCase();
      items = items.filter(
        (p) => p.label.toLowerCase().includes(q) || p.address.toLowerCase().includes(q),
      );
    }
    return items;
  }

  static async create(userId: string, input: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }): Promise<SavedPlace> {
    const now = new Date().toISOString();
    const place: SavedPlace = {
      id: randomUUID(),
      userId,
      label: sanitizeLabel(input.label),
      address: sanitizeAddress(input.address),
      latitude: input.latitude,
      longitude: input.longitude,
      createdAt: now,
      updatedAt: now,
    };

    if (!place.label) {
      throw new Error('Label is required');
    }

    if (!isFirebaseConfigured()) return place;

    const existing = await this.list(userId);
    if (existing.length >= MAX_SAVED_PLACES) {
      throw new Error('Saved places limit reached');
    }

    await getFirestoreDb().collection(COLLECTION).doc(place.id).set(place);
    return place;
  }

  static async update(userId: string, placeId: string, input: Partial<{
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }>): Promise<SavedPlace | null> {
    if (!isFirebaseConfigured()) return null;
    const ref = getFirestoreDb().collection(COLLECTION).doc(placeId);
    const snap = await ref.get();
    if (!snap.exists) return null;

    const current = snap.data() as SavedPlace;
    if (current.userId !== userId) return null;

    const updated: SavedPlace = {
      ...current,
      ...(input.label !== undefined ? { label: sanitizeLabel(input.label) } : {}),
      ...(input.address !== undefined ? { address: sanitizeAddress(input.address) } : {}),
      ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
      ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
      updatedAt: new Date().toISOString(),
    };

    if (!updated.label) throw new Error('Label is required');

    await ref.set(updated);
    return updated;
  }

  static async remove(userId: string, placeId: string): Promise<boolean> {
    if (!isFirebaseConfigured()) return false;
    const ref = getFirestoreDb().collection(COLLECTION).doc(placeId);
    const snap = await ref.get();
    if (!snap.exists) return false;
    const data = snap.data() as SavedPlace;
    if (data.userId !== userId) return false;
    await ref.delete();
    return true;
  }
}
