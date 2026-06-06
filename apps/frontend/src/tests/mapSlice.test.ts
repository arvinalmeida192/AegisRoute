import { describe, it, expect, beforeEach } from 'vitest';

import { useMapStore } from '@/store/mapSlice';

beforeEach(() => {
  useMapStore.setState({
    center: { lat: 19.076, lng: 72.8777 },
    zoom: 13,
    layers: {
      flood: true,
      shade: true,
      segments: true,
      markers: true,
    },
  });
});

describe('mapSlice', () => {
  it('initialises with default Mumbai center', () => {
    const { center } = useMapStore.getState();
    expect(center.lat).toBeCloseTo(19.076);
  });

  it('toggleLayer flips boolean', () => {
    useMapStore.getState().toggleLayer('flood');
    expect(useMapStore.getState().layers.flood).toBe(false);
    useMapStore.getState().toggleLayer('flood');
    expect(useMapStore.getState().layers.flood).toBe(true);
  });

  it('setCenter updates center', () => {
    useMapStore.getState().setCenter({ lat: 1, lng: 2 });
    expect(useMapStore.getState().center).toEqual({ lat: 1, lng: 2 });
  });
});
