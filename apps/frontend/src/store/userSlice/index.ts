import { create } from 'zustand';
import { apiClient } from '@/services/api/client';
import type { RecentSearch, SavedPlace } from '@/types/user';

interface UserState {
  savedPlaces: SavedPlace[];
  recentSearches: RecentSearch[];
  loading: boolean;
  error: string | null;
}

interface UserActions {
  loadPersonalization: () => Promise<void>;
  createSavedPlace: (input: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }) => Promise<SavedPlace>;
  updateSavedPlace: (id: string, input: Partial<{
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }>) => Promise<void>;
  deleteSavedPlace: (id: string) => Promise<void>;
  recordRecentSearch: (input: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }) => Promise<void>;
}

export type UserStore = UserState & UserActions;

export const useUserStore = create<UserStore>((set) => ({
  savedPlaces: [],
  recentSearches: [],
  loading: false,
  error: null,

  loadPersonalization: async () => {
    set({ loading: true, error: null });
    try {
      const [savedPlaces, recentSearches] = await Promise.all([
        apiClient.listSavedPlaces(),
        apiClient.listRecentSearches(),
      ]);
      set({ savedPlaces, recentSearches });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load personalization',
        savedPlaces: [],
        recentSearches: [],
      });
    } finally {
      set({ loading: false });
    }
  },

  createSavedPlace: async (input) => {
    const place = await apiClient.createSavedPlace(input);
    set((s) => ({ savedPlaces: [place, ...s.savedPlaces] }));
    return place;
  },

  updateSavedPlace: async (id, input) => {
    const updated = await apiClient.updateSavedPlace(id, input);
    set((s) => ({
      savedPlaces: s.savedPlaces.map((p) => (p.id === id ? updated : p)),
    }));
  },

  deleteSavedPlace: async (id) => {
    await apiClient.deleteSavedPlace(id);
    set((s) => ({ savedPlaces: s.savedPlaces.filter((p) => p.id !== id) }));
  },

  recordRecentSearch: async (input) => {
    try {
      const entry = await apiClient.recordRecentSearch(input);
      set((s) => ({
        recentSearches: [
          entry,
          ...s.recentSearches.filter((r) => r.label !== entry.label),
        ].slice(0, 20),
      }));
    } catch {
      // Non-blocking personalization
    }
  },
}));
