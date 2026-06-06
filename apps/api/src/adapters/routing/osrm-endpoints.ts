// OSRM endpoint resolution — primary, env fallbacks, and built-in mirrors (SDD §8.1)

export type OsrmProfile = 'driving' | 'cycling' | 'walking';

const OSM_DE_PROFILE_BASE: Record<OsrmProfile, string> = {
  driving: 'https://routing.openstreetmap.de/routed-car',
  cycling: 'https://routing.openstreetmap.de/routed-bike',
  walking: 'https://routing.openstreetmap.de/routed-foot',
};

function parseUrlList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

/** Comma-separated mirror URLs from OSRM_FALLBACK_URLS or OSRM_BASE_URL_FALLBACK. */
export function parseOsrmFallbackUrls(): string[] {
  return parseUrlList(
    process.env['OSRM_FALLBACK_URLS'] ?? process.env['OSRM_BASE_URL_FALLBACK'],
  );
}

/** Built-in public mirrors when env fallbacks are not enough. Disable with OSRM_BUILTIN_MIRRORS=false. */
export function builtinOsrmMirrors(profile: OsrmProfile): string[] {
  if (process.env['OSRM_BUILTIN_MIRRORS'] === 'false') return [];
  return [OSM_DE_PROFILE_BASE[profile]];
}

/**
 * Ordered deduplicated OSRM base URLs for a transport profile.
 * Tries primary first, then explicit fallbacks, then built-in mirrors.
 */
export function resolveOsrmEndpoints(profile: OsrmProfile): string[] {
  const primary =
    process.env['OSRM_BASE_URL']?.replace(/\/$/, '') ?? 'http://router.project-osrm.org';
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const url of [primary, ...parseOsrmFallbackUrls(), ...builtinOsrmMirrors(profile)]) {
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }

  return urls;
}
