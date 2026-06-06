import { afterEach, describe, expect, it } from 'vitest';

import { isExtendedPersistenceEnabled, isPhase5PlusEnabled } from '../../config/featureFlags.js';

describe('featureFlags SDD defaults', () => {
  afterEach(() => {
    delete process.env['ENABLE_EXTENDED_PERSISTENCE'];
    delete process.env['ENABLE_PHASE5_PLUS'];
  });

  it('disables extended persistence by default', () => {
    expect(isExtendedPersistenceEnabled()).toBe(false);
  });

  it('disables phase 5+ by default', () => {
    expect(isPhase5PlusEnabled()).toBe(false);
  });

  it('respects explicit opt-in', () => {
    process.env['ENABLE_EXTENDED_PERSISTENCE'] = 'true';
    expect(isExtendedPersistenceEnabled()).toBe(true);
  });
});
