// In-memory route persistence for GET /routes/:id fallback

import type { RouteResultDTO } from '../routes/mappers.js';

export interface StoredRoute extends RouteResultDTO {
  degraded?: boolean;
}

export class RouteStore {
  private readonly routes = new Map<string, StoredRoute>();

  save(routes: StoredRoute[]): void {
    for (const route of routes) {
      this.routes.set(route.id, route);
    }
  }

  get(id: string): StoredRoute | null {
    return this.routes.get(id) ?? null;
  }

  getBySegmentId(segmentId: string): {
    segmentId: string;
    frs: { value: number; tier: string } | null;
    ss: { value: number; canopyPct: number; shadowPct: number } | null;
  } | null {
    for (const route of this.routes.values()) {
      const seg = route.segments.find((s) => s.id === segmentId);
      if (seg) {
        return {
          segmentId,
          frs: { value: seg.frs, tier: seg.frs_tier },
          ss: { value: seg.ss, canopyPct: seg.ss * 100, shadowPct: seg.ss * 100 },
        };
      }
    }
    return null;
  }
}

export const routeStore = new RouteStore();
