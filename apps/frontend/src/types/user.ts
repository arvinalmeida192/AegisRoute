export type UserRole = 'user' | 'municipal_admin' | 'system_admin';

export interface SavedPlace {
  id: string;
  userId: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecentSearch {
  id: string;
  userId: string;
  label: string;
  address: string;
  latitude: number;
  longitude: number;
  searchedAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface PlaceSuggestion {
  label: string;
  lat: number;
  lng: number;
  source: 'saved' | 'recent' | 'geocode';
  placeId?: string;
}
