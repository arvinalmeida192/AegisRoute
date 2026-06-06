import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useAuthStore } from '@/store/authSlice';
import { useLocationStore } from '@/store/locationSlice';
import { useUserStore } from '@/store/userSlice';
import { Button } from '@/components/ui';
import { PanelSection, SectionHeader } from '@/components/layout/AppLayout';
import { ApiError, apiClient } from '@/services/api/client';
import { LatLng } from '@/types';
import type { PlaceSuggestion } from '@/types/user';

function parseCoords(value: string): LatLng | undefined {
  const match = value.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
  if (!match) return undefined;
  const lat = parseFloat(match[1]!);
  const lng = parseFloat(match[2]!);
  if (isNaN(lat) || isNaN(lng)) return undefined;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return undefined;
  return { lat, lng };
}

interface GeocodeSuggestion {
  label: string;
  lat: number;
  lng: number;
  source?: PlaceSuggestion['source'];
}

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
}

interface LocationInputProps {
  label: string;
  placeholder: string;
  value: string;
  committedLabel?: string;
  resolvedCoords?: LatLng;
  personalSuggestions?: PlaceSuggestion[];
  onChange: (v: string) => void;
  onCommit: (label: string, coords?: LatLng) => void;
  onResolvedCommit?: (label: string, coords: LatLng, address: string) => void;
  canSave?: boolean;
  onSavePlace?: (label: string, address: string, coords: LatLng) => void;
  pinColor: string;
  pinLabel: string;
  error?: string;
}

function isResolvedPlace(
  value: string,
  committedLabel?: string,
  resolvedCoords?: LatLng,
): boolean {
  const trimmed = value.trim();
  return Boolean(
    trimmed &&
    resolvedCoords &&
    committedLabel &&
    trimmed === committedLabel.trim(),
  );
}

function pickBestSuggestion(
  query: string,
  results: GeocodeSuggestion[],
  preferredIndex = 0,
): GeocodeSuggestion | null {
  if (results.length === 0) return null;
  const q = query.trim().toLowerCase();
  const exact = results.find((r) => r.label.toLowerCase() === q);
  if (exact) return exact;
  const idx = Math.min(Math.max(preferredIndex, 0), results.length - 1);
  return results[idx] ?? results[0] ?? null;
}

function LocationInputField({
  label,
  placeholder,
  value,
  committedLabel,
  resolvedCoords,
  personalSuggestions = [],
  onChange,
  onCommit,
  onResolvedCommit,
  canSave,
  onSavePlace,
  pinColor,
  pinLabel,
  error,
}: LocationInputProps) {
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loadingGeo, setLoadingGeo] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [dropdownPos, setDropdownPos] = useState<DropdownPosition | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipBlurCommitRef = useRef(false);
  const geocodeSeqRef = useRef(0);
  const suggestionsRef = useRef<GeocodeSuggestion[]>([]);
  const activeIndexRef = useRef(-1);
  const lastCommitRef = useRef<{ label: string; coords?: LatLng }>({ label: '' });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    suggestionsRef.current = suggestions;
  }, [suggestions]);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (isResolvedPlace(value, committedLabel, resolvedCoords)) {
      lastCommitRef.current = { label: value, coords: resolvedCoords };
    }
  }, [value, committedLabel, resolvedCoords]);

  const clearSuggestionState = useCallback(() => {
    setSuggestions([]);
    setActiveIndex(-1);
    setGeoError(null);
    setDropdownPos(null);
    setLoadingGeo(false);
  }, []);

  const updateDropdownPosition = useCallback(() => {
    const el = inputRef.current;
    if (!el) {
      setDropdownPos(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setDropdownPos({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  }, []);

  const geocodeQuery = useCallback(async (query: string): Promise<GeocodeSuggestion[] | null> => {
    if (query.length < 3 || parseCoords(query)) return [];
    const seq = ++geocodeSeqRef.current;
    const results = await apiClient.geocode(query);
    if (seq !== geocodeSeqRef.current) return null;
    return results;
  }, []);

  const personalRef = useRef(personalSuggestions);
  useEffect(() => {
    personalRef.current = personalSuggestions;
  }, [personalSuggestions]);

  const filterPersonal = useCallback((query: string): GeocodeSuggestion[] => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return personalRef.current
      .filter((p) => p.label.toLowerCase().includes(q) || p.lat.toString().includes(q))
      .map((p) => ({ label: p.label, lat: p.lat, lng: p.lng, source: p.source }));
  }, []);

  const fetchSuggestions = useCallback(async (query: string) => {
    if (isResolvedPlace(query, committedLabel, resolvedCoords)) {
      clearSuggestionState();
      return;
    }

    const personal = filterPersonal(query);
    if (personal.length > 0) {
      setSuggestions(personal);
      setActiveIndex(0);
      updateDropdownPosition();
      setGeoError(null);
      setLoadingGeo(false);
    }

    if (query.length < 3 || parseCoords(query)) {
      if (personal.length === 0) clearSuggestionState();
      return;
    }

    setLoadingGeo(true);
    setGeoError(null);
    try {
      const results = await geocodeQuery(query);
      if (results === null) return;
      const geocoded = results.map((r) => ({ ...r, source: 'geocode' as const }));
      const merged = [...personal, ...geocoded.filter(
        (g) => !personal.some((p) => p.label.toLowerCase() === g.label.toLowerCase()),
      )];
      setSuggestions(merged);
      setActiveIndex(merged.length > 0 ? 0 : -1);
      if (merged.length === 0) {
        setGeoError('No places found — try a different name or use "lat, lng"');
        setDropdownPos(null);
      } else {
        updateDropdownPosition();
      }
    } catch (err) {
      setSuggestions([]);
      setActiveIndex(-1);
      setDropdownPos(null);
      setGeoError(
        err instanceof ApiError
          ? err.message
          : 'Place search unavailable — use "lat, lng" coordinates',
      );
    } finally {
      setLoadingGeo(false);
    }
  }, [clearSuggestionState, committedLabel, filterPersonal, geocodeQuery, resolvedCoords, updateDropdownPosition]);

  useEffect(() => {
    const trimmed = value.trim();
    if (isResolvedPlace(trimmed, committedLabel, resolvedCoords)) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      geocodeSeqRef.current += 1;
      clearSuggestionState();
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void fetchSuggestions(trimmed);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, committedLabel, resolvedCoords, clearSuggestionState, fetchSuggestions]);

  useEffect(() => {
    if (suggestions.length === 0) return;
    updateDropdownPosition();
    const onReposition = () => updateDropdownPosition();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [suggestions.length, updateDropdownPosition]);

  const applySuggestion = useCallback((s: GeocodeSuggestion) => {
    const coords = { lat: s.lat, lng: s.lng };
    lastCommitRef.current = { label: s.label, coords };
    onChange(s.label);
    onCommit(s.label, coords);
    onResolvedCommit?.(s.label, coords, s.label);
    setSuggestions([]);
    setActiveIndex(-1);
    setDropdownPos(null);
    setGeoError(null);
  }, [onChange, onCommit, onResolvedCommit]);

  const commitValue = useCallback(async (
    rawValue: string,
    options?: { preferredIndex?: number; visibleSuggestions?: GeocodeSuggestion[] },
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      lastCommitRef.current = { label: '' };
      onCommit('', undefined);
      return;
    }

    const coords = parseCoords(trimmed);
    if (coords) {
      lastCommitRef.current = { label: trimmed, coords };
      onCommit(trimmed, coords);
      onResolvedCommit?.(trimmed, coords, trimmed);
      return;
    }

    const last = lastCommitRef.current;
    if (last.coords && trimmed === last.label.trim()) {
      onCommit(trimmed, last.coords);
      return;
    }

    const visible = options?.visibleSuggestions ?? suggestionsRef.current;
    if (visible.length > 0) {
      const best = pickBestSuggestion(
        trimmed,
        visible,
        options?.preferredIndex ?? activeIndexRef.current,
      );
      if (best) {
        applySuggestion(best);
        return;
      }
    }

    if (trimmed.length < 3) {
      onCommit(trimmed, undefined);
      return;
    }

    setLoadingGeo(true);
    setGeoError(null);
    try {
      const results = await geocodeQuery(trimmed);
      if (results === null) return;
      const best = pickBestSuggestion(trimmed, results, options?.preferredIndex ?? 0);
      if (best) {
        applySuggestion(best);
      } else {
        setGeoError('No places found — try a different name or use "lat, lng"');
        onCommit(trimmed, undefined);
      }
    } catch (err) {
      setGeoError(
        err instanceof ApiError
          ? err.message
          : 'Place search unavailable — use "lat, lng" coordinates',
      );
      onCommit(trimmed, undefined);
    } finally {
      setLoadingGeo(false);
      setSuggestions([]);
      setActiveIndex(-1);
      setDropdownPos(null);
    }
  }, [applySuggestion, geocodeQuery, onCommit]);

  const handleBlur = () => {
    const valueAtBlur = value;
    setTimeout(() => {
      setSuggestions([]);
      setActiveIndex(-1);
      setDropdownPos(null);
      if (skipBlurCommitRef.current) {
        skipBlurCommitRef.current = false;
        return;
      }
      void commitValue(valueAtBlur, {
        preferredIndex: activeIndexRef.current,
        visibleSuggestions: suggestionsRef.current,
      });
    }, 150);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i < 0 ? 0 : i + 1, suggestions.length - 1));
      return;
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i <= 0 ? 0 : i - 1, 0));
      return;
    }
    if (e.key === 'Escape') {
      setSuggestions([]);
      setActiveIndex(-1);
      setDropdownPos(null);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      skipBlurCommitRef.current = true;
      void commitValue(value, {
        preferredIndex: activeIndexRef.current,
        visibleSuggestions: suggestionsRef.current,
      });
    }
  };

  const pickSuggestion = (s: GeocodeSuggestion) => {
    skipBlurCommitRef.current = true;
    applySuggestion(s);
  };

  const dropdown = suggestions.length > 0 && dropdownPos
    ? createPortal(
        <ul
          role="listbox"
          className="fixed z-[9999] bg-aegis-card border border-aegis-border rounded-lg shadow-lg max-h-40 overflow-y-auto"
          style={{
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
          }}
        >
          {suggestions.map((s, i) => (
            <li key={`${s.lat}-${s.lng}-${s.label}`} role="option" aria-selected={i === activeIndex}>
              <button
                type="button"
                className={clsx(
                  'w-full text-left px-3 py-2 text-xs truncate text-aegis-text',
                  i === activeIndex ? 'bg-aegis-border/60' : 'hover:bg-aegis-border/40',
                )}
                onPointerDown={(e) => {
                  e.preventDefault();
                  pickSuggestion(s);
                }}
              >
                <span className="block truncate">{s.label}</span>
                {s.source && s.source !== 'geocode' && (
                  <span className="text-[10px] text-aegis-accent font-mono uppercase">
                    {s.source === 'saved' ? 'Saved' : 'Recent'}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )
    : null;

  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-[11px] font-mono text-aegis-textMuted uppercase tracking-wider">
        <span
          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0"
          style={{ backgroundColor: pinColor }}
          aria-hidden="true"
        >
          {pinLabel}
        </span>
        {label}
      </label>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={label}
        className={clsx(
          'w-full px-3 py-2.5 rounded-lg text-sm bg-aegis-card border transition-colors outline-none',
          'text-aegis-text placeholder:text-aegis-muted',
          'focus:border-aegis-accent focus:ring-1 focus:ring-aegis-accent/30',
          error ? 'border-risk-critical/60' : 'border-aegis-border',
        )}
      />
      {loadingGeo && (
        <p className="text-[10px] text-aegis-textMuted font-mono">Searching places…</p>
      )}
      {geoError && !loadingGeo && (
        <p className="text-[10px] text-aegis-textMuted font-mono">{geoError}</p>
      )}
      {dropdown}
      {canSave && resolvedCoords && value.trim() && onSavePlace && (
        <button
          type="button"
          className="text-[10px] text-aegis-accent font-mono hover:underline"
          onClick={() => onSavePlace(value.trim(), value.trim(), resolvedCoords)}
        >
          Save this location
        </button>
      )}
      {error && <p className="text-[10px] text-risk-critical font-mono">{error}</p>}
    </div>
  );
}

export function SearchPanel() {
  const { origin, destination, setOrigin, setDest, detectLocation, gpsLoading, gpsError } =
    useLocationStore();
  const { user } = useAuthStore();
  const { savedPlaces, recentSearches, recordRecentSearch, createSavedPlace, loadPersonalization } =
    useUserStore();

  const [originText, setOriginText] = useState(origin?.label ?? '');
  const [destText, setDestText] = useState(destination?.label ?? '');
  const [originErr, setOriginErr] = useState('');
  const [destErr, setDestErr] = useState('');

  useEffect(() => {
    if (user) void loadPersonalization();
  }, [user, loadPersonalization]);

  const personalSuggestions: PlaceSuggestion[] = [
    ...savedPlaces.map((p) => ({
      label: p.label,
      lat: p.latitude,
      lng: p.longitude,
      source: 'saved' as const,
      placeId: p.id,
    })),
    ...recentSearches.map((r) => ({
      label: r.label,
      lat: r.latitude,
      lng: r.longitude,
      source: 'recent' as const,
    })),
  ];

  const trackRecent = (label: string, coords: LatLng, address: string) => {
    if (!user) return;
    void recordRecentSearch({
      label,
      address,
      latitude: coords.lat,
      longitude: coords.lng,
    });
  };

  const savePlace = (label: string, address: string, coords: LatLng) => {
    if (!user) return;
    void createSavedPlace({
      label,
      address,
      latitude: coords.lat,
      longitude: coords.lng,
    });
  };

  const commitOrigin = (label: string, coords?: LatLng) => {
    if (label && !coords) {
      setOriginErr('Pick a place from suggestions or enter "lat, lng"');
    } else {
      setOriginErr('');
    }
    setOrigin(label ? { label, coords } : null);
  };

  const commitDest = (label: string, coords?: LatLng) => {
    if (label && !coords) {
      setDestErr('Pick a place from suggestions or enter "lat, lng"');
    } else {
      setDestErr('');
    }
    setDest(label ? { label, coords } : null);
  };

  const handleDetectLocation = async () => {
    await detectLocation();
    const { origin: o } = useLocationStore.getState();
    if (o) {
      setOriginText(o.label);
      setOriginErr('');
    }
  };

  return (
    <div>
      <SectionHeader title="Route Search" subtitle="Address, place name, or lat/lng coordinates" />
      <PanelSection className="space-y-4">
        <LocationInputField
          label="Origin"
          placeholder="Mumbai CST or 19.076, 72.877"
          value={originText}
          committedLabel={origin?.label}
          resolvedCoords={origin?.coords}
          personalSuggestions={personalSuggestions}
          onChange={setOriginText}
          onCommit={commitOrigin}
          onResolvedCommit={trackRecent}
          canSave={!!user}
          onSavePlace={savePlace}
          pinColor="#2188ff"
          pinLabel="A"
          error={originErr}
        />

        <Button
          variant="ghost"
          size="sm"
          className="w-full border border-aegis-border gap-2"
          onClick={handleDetectLocation}
          loading={gpsLoading}
          aria-label="Use my current location as origin"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="3" strokeWidth={2} />
            <path strokeWidth={2} strokeLinecap="round"
              d="M12 2v3m0 14v3M2 12h3m14 0h3" />
          </svg>
          Use my location
        </Button>

        {gpsError && (
          <p className="text-[10px] text-risk-critical font-mono">{gpsError}</p>
        )}

        <LocationInputField
          label="Destination"
          placeholder="Gateway of India or 18.928, 72.832"
          value={destText}
          committedLabel={destination?.label}
          resolvedCoords={destination?.coords}
          personalSuggestions={personalSuggestions}
          onChange={setDestText}
          onCommit={commitDest}
          onResolvedCommit={trackRecent}
          canSave={!!user}
          onSavePlace={savePlace}
          pinColor="#7c3aed"
          pinLabel="B"
          error={destErr}
        />

        <div className="flex gap-2">
          <div className={clsx(
            'flex-1 h-1 rounded-full transition-colors',
            origin?.coords ? 'bg-aegis-accent' : 'bg-aegis-border',
          )} />
          <div className={clsx(
            'flex-1 h-1 rounded-full transition-colors',
            destination?.coords ? 'bg-[#7c3aed]' : 'bg-aegis-border',
          )} />
        </div>
      </PanelSection>
    </div>
  );
}
