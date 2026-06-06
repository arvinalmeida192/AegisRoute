// =============================================================
// apps/api/src/scoring/ResilientSSClient.ts
// SS client with retry + explicit degraded fallback metadata
// =============================================================

import { loadScoringConfig } from '../config/scoring.js';
import { logger } from '../observability/logger.js';
import { withRetry } from '../utils/retry/index.js';
import {
  StubSSClient,
  type SSRequest,
  type SSResponse,
  type ISSClient,
} from './SSClient.js';
import { HttpSSClient } from './HttpSSClient.js';
import { markScoringSidecarHealthy, markScoringSidecarUnavailable } from './ScoringHealthService.js';
import { AegisError } from '../types/internal/index.js';

export class ResilientSSClient implements ISSClient {
  private readonly http: HttpSSClient;
  private readonly stub = new StubSSClient();
  private readonly config = loadScoringConfig();

  constructor() {
    this.http = new HttpSSClient(this.config);
  }

  score(request: SSRequest): Promise<SSResponse> {
    return this.scoreBatch([request]).then((r) => r[0]!);
  }

  async scoreBatch(requests: SSRequest[]): Promise<SSResponse[]> {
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
      logger.warn('ss_sidecar_fallback', { error: message, segmentCount: requests.length });

      if (!this.config.allowStubFallback) {
        throw new AegisError(
          'scoring-unavailable',
          `SS scoring sidecar unavailable: ${message}`,
          503,
        );
      }

      return this.withDegradedFlag(await this.stub.scoreBatch(requests), message);
    }
  }

  private withDegradedFlag(results: SSResponse[], reason: string): SSResponse[] {
    return results.map((r) => ({
      ...r,
      degraded: true,
      degradedReason: reason,
    }));
  }
}
