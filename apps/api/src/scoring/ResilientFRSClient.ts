// =============================================================
// apps/api/src/scoring/ResilientFRSClient.ts
// FRS client with retry + explicit degraded fallback metadata
// =============================================================

import { loadScoringConfig } from '../config/scoring.js';
import { logger } from '../observability/logger.js';
import { withRetry } from '../utils/retry/index.js';
import {
  StubFRSClient,
  type FRSRequest,
  type FRSResponse,
  type IFRSClient,
} from './FRSClient.js';
import { HttpFRSClient } from './HttpFRSClient.js';
import { markScoringSidecarHealthy, markScoringSidecarUnavailable } from './ScoringHealthService.js';
import { AegisError } from '../types/internal/index.js';

export class ResilientFRSClient implements IFRSClient {
  private readonly http: HttpFRSClient;
  private readonly stub = new StubFRSClient();
  private readonly config = loadScoringConfig();

  constructor() {
    this.http = new HttpFRSClient(this.config);
  }

  score(request: FRSRequest): Promise<FRSResponse> {
    return this.scoreBatch([request]).then((r) => r[0]!);
  }

  async scoreBatch(requests: FRSRequest[]): Promise<FRSResponse[]> {
    if (!this.config.enabled) {
      return this.withDegradedFlag(await this.stub.scoreBatch(requests), 'scoring_disabled');
    }

    const start = Date.now();
    try {
      const results = await withRetry(
        () => this.http.scoreBatch(requests),
        { maxAttempts: this.config.retryAttempts, baseDelayMs: 200 },
      );
      markScoringSidecarHealthy(Date.now() - start);
      return results;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      markScoringSidecarUnavailable(message);
      logger.warn('frs_sidecar_fallback', { error: message, segmentCount: requests.length });

      if (!this.config.allowStubFallback) {
        throw new AegisError(
          'scoring-unavailable',
          `FRS scoring sidecar unavailable: ${message}`,
          503,
        );
      }

      return this.withDegradedFlag(await this.stub.scoreBatch(requests), message);
    }
  }

  private withDegradedFlag(results: FRSResponse[], reason: string): FRSResponse[] {
    return results.map((r) => ({
      ...r,
      degraded: true,
      degradedReason: reason,
    }));
  }
}
