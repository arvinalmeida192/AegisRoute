// =============================================================
// apps/api/src/providers/weather/weather-provider.interface.ts
// AegisRoute — Weather provider contract
// =============================================================

import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedWeather } from '../../types/external/weather.js';

export interface IWeatherAdapter {
  readonly providerName: string;

  /**
   * Fetch current weather conditions for the given coordinates.
   *
   * @throws ProviderError on network failure, timeout, or upstream error.
   */
  fetchWeather(location: LatLng): Promise<NormalizedWeather>;
}
