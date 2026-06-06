// =============================================================
// apps/api/src/types/external/weather.ts
// AegisRoute — Normalized weather DTOs
// =============================================================

export interface NormalizedWeather {
  /** Rainfall in mm per hour */
  rainfallMmHour: number;
  /** Relative humidity as a percentage (0–100) */
  humidityPct: number;
  /** Air temperature in Celsius */
  temperatureC: number;
  /** ISO-8601 timestamp of when the data was fetched */
  fetchedAt: string;
  /** Provider that generated this reading */
  provider: string;
}

// =============================================================
// Raw provider shapes
// =============================================================

/** OpenWeatherMap current weather API response (subset) */
export interface OpenWeatherResponse {
  main: {
    temp: number;       // Kelvin
    humidity: number;   // %
  };
  rain?: { '1h'?: number }; // mm/h
  dt: number;               // Unix timestamp
  cod: number | string;
  message?: string;
}

/** Open-Meteo current weather API response (subset) */
export interface OpenMeteoResponse {
  current_weather?: {
    temperature: number;   // Celsius
    windspeed: number;
    weathercode: number;
  };
  hourly?: {
    time: string[];
    relativehumidity_2m: number[];
    precipitation: number[];       // mm (hourly)
  };
  error?: boolean;
  reason?: string;
}
