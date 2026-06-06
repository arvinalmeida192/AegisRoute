import { describe, it, expect } from 'vitest';

import {
  antecedentSaturationIndex,
  nowcastWeight,
  sampleForecastAt,
  type HourlyForecastSeries,
} from '../../adapters/weather/open-meteo-forecast.adapter.js';

function makeSeries(): HourlyForecastSeries {
  const base = new Date('2026-06-06T12:00:00.000Z');
  const times: Date[] = [];
  const precipitationMm: number[] = [];
  const precipitationProbabilityPct: number[] = [];
  const humidityPct: number[] = [];

  for (let h = 0; h < 48; h++) {
    times.push(new Date(base.getTime() + h * 3600_000));
    precipitationMm.push(h === 3 ? 10 : 2);
    precipitationProbabilityPct.push(h === 3 ? 90 : 30);
    humidityPct.push(70);
  }

  return {
    times,
    precipitationMm,
    precipitationProbabilityPct,
    humidityPct,
    fetchedAt: base.toISOString(),
    provider: 'test',
  };
}

describe('Open-Meteo forecast adapter helpers', () => {
  it('interpolates precipitation between hourly buckets', () => {
    const series = makeSeries();
    const at = new Date('2026-06-06T15:30:00.000Z');
    const sample = sampleForecastAt(series, at);

    expect(sample.precipitationMmHr).toBeGreaterThan(2);
    expect(sample.precipitationMmHr).toBeLessThan(10);
    expect(sample.precipitationProbabilityPct).toBeGreaterThan(30);
  });

  it('computes antecedent saturation from lookback window', () => {
    const series = makeSeries();
    const at = new Date('2026-06-06T16:00:00.000Z');
    const sat = antecedentSaturationIndex(series, at, 6, 30);

    expect(sat).toBeGreaterThan(0);
    expect(sat).toBeLessThanOrEqual(1);
  });

  it('nowcast weight decays with time from departure', () => {
    const departure = new Date('2026-06-06T14:00:00.000Z');
    const near = new Date('2026-06-06T14:05:00.000Z');
    const far = new Date('2026-06-06T16:00:00.000Z');

    expect(nowcastWeight(departure, near, 900)).toBeGreaterThan(nowcastWeight(departure, far, 900));
  });

  it('handles JSON-deserialized forecast times from Redis cache', () => {
    const series = makeSeries();
    const cached = JSON.parse(JSON.stringify(series)) as HourlyForecastSeries;
    const at = new Date('2026-06-06T15:30:00.000Z');

    expect(() => sampleForecastAt(cached, at)).not.toThrow();
    const sample = sampleForecastAt(cached, at);
    expect(sample.precipitationMmHr).toBeGreaterThan(0);
    expect(antecedentSaturationIndex(cached, at, 6, 30)).toBeGreaterThan(0);
  });
});
