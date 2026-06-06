// Local geocoding fixtures for dev/CI when Nominatim is unavailable.

import type { IGeocodingAdapter } from '../../providers/geocoding/geocoding-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedGeocodingResult } from '../../types/external/geocoding.js';

const PROVIDER = 'fixture' as const;

interface FixturePlace {
  displayName: string;
  coordinates: LatLng;
  terms: string[];
}

const FIXTURE_PLACES: FixturePlace[] = [
  {
    displayName: 'Mumbai, Maharashtra, India',
    coordinates: { lat: 19.076, lng: 72.8777 },
    terms: ['mumbai', 'bombay'],
  },
  {
    displayName: 'Chhatrapati Shivaji Terminus, Mumbai',
    coordinates: { lat: 18.9402, lng: 72.8354 },
    terms: ['cst', 'csmt', 'chhatrapati', 'shivaji', 'terminus', 'vt', 'victoria'],
  },
  {
    displayName: 'Gateway of India, Mumbai',
    coordinates: { lat: 18.922, lng: 72.8347 },
    terms: ['gateway', 'gateway of india', 'apollo bunder'],
  },
  {
    displayName: 'Bandra West, Mumbai',
    coordinates: { lat: 19.0596, lng: 72.8295 },
    terms: ['bandra'],
  },
  {
    displayName: 'Andheri East, Mumbai',
    coordinates: { lat: 19.1136, lng: 72.8697 },
    terms: ['andheri'],
  },
  {
    displayName: 'Powai, Mumbai',
    coordinates: { lat: 19.1176, lng: 72.906 },
    terms: ['powai', 'iit bombay'],
  },
  {
    displayName: 'Colaba, Mumbai',
    coordinates: { lat: 18.9067, lng: 72.8147 },
    terms: ['colaba'],
  },
  {
    displayName: 'Dadar, Mumbai',
    coordinates: { lat: 19.0178, lng: 72.8478 },
    terms: ['dadar'],
  },
];

function scorePlace(place: FixturePlace, query: string): number {
  const q = query.toLowerCase().trim();
  if (!q) return 0;

  const name = place.displayName.toLowerCase();
  if (name.includes(q)) return 100;
  if (place.terms.some((t) => t.includes(q) || q.includes(t))) return 80;

  const tokens = q.split(/\s+/).filter(Boolean);
  let score = 0;
  for (const token of tokens) {
    if (name.includes(token)) score += 20;
    if (place.terms.some((t) => t.includes(token) || token.includes(t))) score += 15;
  }
  return score;
}

export class FixtureGeocodingAdapter implements IGeocodingAdapter {
  readonly providerName = PROVIDER;

  async forwardGeocode(query: string): Promise<NormalizedGeocodingResult[]> {
    const ranked = FIXTURE_PLACES
      .map((place) => ({ place, score: scorePlace(place, query) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return ranked.map(({ place }) => ({
      displayName: place.displayName,
      coordinates: place.coordinates,
      provider: PROVIDER,
    }));
  }

  async reverseGeocode(location: LatLng): Promise<NormalizedGeocodingResult> {
    let best: FixturePlace | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const place of FIXTURE_PLACES) {
      const dLat = place.coordinates.lat - location.lat;
      const dLng = place.coordinates.lng - location.lng;
      const dist = dLat * dLat + dLng * dLng;
      if (dist < bestDist) {
        bestDist = dist;
        best = place;
      }
    }

    return {
      displayName: best?.displayName ?? `${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`,
      coordinates: location,
      provider: PROVIDER,
    };
  }
}

export function createFixtureGeocodingAdapter(): FixtureGeocodingAdapter {
  return new FixtureGeocodingAdapter();
}

export function geocodingStubFallbackAllowed(): boolean {
  if (process.env['MOCK_PROVIDERS'] === 'true') return true;
  if (process.env['GEOCODING_ALLOW_STUB_FALLBACK'] === 'true') return true;
  return process.env['NODE_ENV'] !== 'production';
}
