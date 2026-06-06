import { describe, expect, it } from 'vitest';

import { dbTierToApiTier } from '../../utils/tierMapper.js';

describe('tierMapper SDD alignment', () => {
  it('maps DB flood tiers to API frs_tier', () => {
    expect(dbTierToApiTier('safe')).toBe('low');
    expect(dbTierToApiTier('caution')).toBe('moderate');
    expect(dbTierToApiTier('danger')).toBe('high');
    expect(dbTierToApiTier('critical')).toBe('critical');
  });
});
