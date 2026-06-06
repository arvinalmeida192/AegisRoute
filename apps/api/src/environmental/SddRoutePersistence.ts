// SDD golden-path persistence — routes and scores

import { RouteRepository } from '../db/repositories/RouteRepository.js';
import { ScoreRepository } from '../db/repositories/ScoreRepository.js';
import type { PipelineResult, RankedRoute } from '../types/internal/index.js';
import type { RouteResultDTO } from '../routes/mappers.js';
import { routeStore } from '../services/RouteStore.js';
import { enqueueWebSocketBroadcast } from '../queues/index.js';
import { publishEvent } from '../realtime/EventBus.js';
import { STREAM_EVENTS } from '../realtime/EventTypes.js';

export interface SddPersistedRoute extends RouteResultDTO {
  degraded?: boolean;
}

export class SddRoutePersistence {
  private readonly scores = new ScoreRepository();
  private readonly routes = new RouteRepository();

  async persistPipelineResult(
    result: PipelineResult,
    dtos: RouteResultDTO[],
  ): Promise<SddPersistedRoute[]> {
    const enriched: SddPersistedRoute[] = [];
    const weatherFetchedAt = new Date().toISOString();

    for (let i = 0; i < result.routes.length; i++) {
      const route = result.routes[i]!;
      const dto = dtos[i]!;

      await this.routes.persistRankedRoute(
        route,
        route.requestId,
        result.preferenceMode,
        result.transportProfile,
      );

      await this.persistSegmentScores(route, weatherFetchedAt);

      const event = {
        type: STREAM_EVENTS.ROUTE_UPDATED,
        payload: { routeId: route.id, rank: route.rank, recommended: route.recommended },
      };
      publishEvent(event);
      void enqueueWebSocketBroadcast(event as unknown as Record<string, unknown>).catch(() => undefined);

      enriched.push({ ...dto, degraded: result.metadata.degraded });
    }

    routeStore.save(enriched);
    return enriched;
  }

  private async persistSegmentScores(route: RankedRoute, weatherFetchedAt: string): Promise<void> {
    for (const seg of route.segments) {
      if (!seg.score) continue;

      const overlap = seg.score.frs.floodOverlapPct ?? 0;

      await this.scores.insertFloodScore({
        segmentId: seg.id,
        rainfallMmHr: seg.score.frs.rainfallMmHr ?? 0,
        floodOverlapPct: overlap,
        frsValue: seg.score.frs.value,
        tier: seg.score.frs.tier,
        weatherSnapshot: {
          rainfall_mm_hr: seg.score.frs.rainfallMmHr ?? 0,
          fetched_at: weatherFetchedAt,
        },
      });
      await this.scores.insertShadeScore({
        segmentId: seg.id,
        canopyPct: seg.score.ss.canopyPct,
        shadowPct: seg.score.ss.shadowPct,
        ssValue: seg.score.ss.value,
      });
    }
  }

  getStoredRoute(id: string): SddPersistedRoute | null {
    return routeStore.get(id) as SddPersistedRoute | null;
  }
}
