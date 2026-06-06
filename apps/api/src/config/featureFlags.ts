// SDD scope flags — Phase 5–8 gated per ADR-006

function envFlag(name: string, defaultValue: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return defaultValue;
  return raw === 'true' || raw === '1';
}

/** Persist ai_insights / environmental_snapshots (off by default in test/dev). */
export function isExtendedPersistenceEnabled(): boolean {
  return envFlag('ENABLE_EXTENDED_PERSISTENCE', false);
}

/** Phase 5–8 experimental routers (removed from SDD core; must stay false). */
export function isPhase5PlusEnabled(): boolean {
  return envFlag('ENABLE_PHASE5_PLUS', false);
}
