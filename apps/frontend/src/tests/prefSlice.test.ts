import { describe, it, expect, beforeEach } from 'vitest';

import { usePrefStore } from '@/store/prefSlice';

beforeEach(() => {
  usePrefStore.setState({
    mode: 'balanced',
    maxRoutes: 3,
    avoidHighways: false,
  });
});

describe('prefSlice', () => {
  it('setMode updates mode', () => {
    usePrefStore.getState().setMode('fastest');
    expect(usePrefStore.getState().mode).toBe('fastest');
  });

  it('setMaxRoutes updates maxRoutes', () => {
    usePrefStore.getState().setMaxRoutes(5);
    expect(usePrefStore.getState().maxRoutes).toBe(5);
  });

  it('setAvoidHighways toggles avoidHighways', () => {
    usePrefStore.getState().setAvoidHighways(true);
    expect(usePrefStore.getState().avoidHighways).toBe(true);
  });
});
