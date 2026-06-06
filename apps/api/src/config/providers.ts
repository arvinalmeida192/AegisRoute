// =============================================================
// apps/api/src/config/providers.ts
// AegisRoute — External provider environment config
// =============================================================

export interface ProviderConfig {
  routingProvider: string;
  weatherProvider: string;
  geocodingProvider: string;
  osrmBaseUrl: string | undefined;
  osrmTimeoutMs: number;
  googleMapsApiKey: string | undefined;
  openWeatherApiKey: string | undefined;
  nominatimBaseUrl: string;
  mockMode: boolean;
}

export function loadProviderConfig(): ProviderConfig {
  return {
    routingProvider: process.env['ROUTING_PROVIDER'] ?? 'osrm',
    weatherProvider: process.env['WEATHER_PROVIDER'] ?? 'openweather',
    geocodingProvider: process.env['GEOCODING_PROVIDER'] ?? 'nominatim',
    osrmBaseUrl: process.env['OSRM_BASE_URL'],
    osrmTimeoutMs: parseInt(process.env['OSRM_TIMEOUT_MS'] ?? '8000', 10),
    googleMapsApiKey: process.env['GOOGLE_MAPS_API_KEY'],
    openWeatherApiKey: process.env['OPENWEATHER_API_KEY'],
    nominatimBaseUrl: process.env['NOMINATIM_BASE_URL'] ?? 'https://nominatim.openstreetmap.org',
    mockMode: process.env['MOCK_PROVIDERS'] === 'true',
  };
}
