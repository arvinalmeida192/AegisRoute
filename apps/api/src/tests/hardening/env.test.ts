import { describe, expect, it } from 'vitest';

import { validateEnvironment } from '../../config/env.js';
import { getScoringHealthReport } from '../../scoring/ScoringHealthService.js';

describe('production hardening', () => {
  it('validateEnvironment passes in test mode with dev defaults', () => {
    const result = validateEnvironment();
    expect(result.ok).toBe(true);
  });

  it('getScoringHealthReport returns structured sidecar status', () => {
    const report = getScoringHealthReport();
    expect(report).toHaveProperty('status');
    expect(report).toHaveProperty('enabled');
    expect(report).toHaveProperty('usingStubFallback');
  });
});
