import { create } from 'zustand';
import { RoutingMode } from '@/types';

interface PrefState {
  mode: RoutingMode;
  maxRoutes: number;
  avoidHighways: boolean;
}

interface PrefActions {
  setMode: (mode: RoutingMode) => void;
  setMaxRoutes: (n: number) => void;
  setAvoidHighways: (v: boolean) => void;
}

export type PrefStore = PrefState & PrefActions;

export const usePrefStore = create<PrefStore>((set) => ({
  mode: 'balanced',
  maxRoutes: 3,
  avoidHighways: false,

  setMode: (mode) => set({ mode }),
  setMaxRoutes: (maxRoutes) => set({ maxRoutes }),
  setAvoidHighways: (avoidHighways) => set({ avoidHighways }),
}));
