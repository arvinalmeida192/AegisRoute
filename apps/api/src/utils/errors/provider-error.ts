// =============================================================
// apps/api/src/utils/errors/provider-error.ts
// AegisRoute — Normalized provider error shapes
// All external API errors are coerced into ProviderError before
// being propagated to business logic.
// =============================================================

export type ProviderName =
  | 'osrm'
  | 'google-directions'
  | 'openweather'
  | 'open-meteo'
  | 'nominatim'
  | 'opentopodata'
  | 'overpass';

export interface ProviderErrorMeta {
  /** Which external provider produced the error */
  provider: ProviderName;
  /** HTTP status code from the upstream response, if available */
  statusCode?: number;
  /** Whether this error class is safe to retry */
  retryable: boolean;
  /** Whether the error was caused by a request timeout */
  isTimeout: boolean;
  /** Upstream error identifier (e.g. OSRM 'NoRoute', OWM error code) */
  upstreamErrorId?: string;
}

export class ProviderError extends Error {
  public readonly meta: ProviderErrorMeta;

  constructor(message: string, meta: ProviderErrorMeta, cause?: unknown) {
    super(message);
    this.name = 'ProviderError';
    this.meta = meta;
    if (cause) {
      this.cause = cause;
    }
  }

  get retryable(): boolean {
    return this.meta.retryable;
  }

  get isTimeout(): boolean {
    return this.meta.isTimeout;
  }
}

// =============================================================
// Helper constructors
// =============================================================

export function makeTimeoutError(provider: ProviderName, url: string): ProviderError {
  return new ProviderError(`Request to ${provider} timed out (${url})`, {
    provider,
    retryable: true,
    isTimeout: true,
  });
}

export function makeNetworkError(provider: ProviderName, cause: unknown): ProviderError {
  return new ProviderError(`Network error from ${provider}`, {
    provider,
    retryable: true,
    isTimeout: false,
  }, cause);
}

export function makeUpstreamError(
  provider: ProviderName,
  statusCode: number,
  upstreamErrorId?: string,
): ProviderError {
  const retryable = statusCode >= 500 || statusCode === 429;
  return new ProviderError(
    `Upstream ${provider} returned HTTP ${statusCode}${upstreamErrorId ? ` (${upstreamErrorId})` : ''}`,
    {
      provider,
      statusCode,
      retryable,
      isTimeout: false,
      ...(upstreamErrorId !== undefined ? { upstreamErrorId } : {}),
    },
  );
}

export function makeValidationError(provider: ProviderName, detail: string): ProviderError {
  return new ProviderError(`${provider} response validation failed: ${detail}`, {
    provider,
    retryable: false,
    isTimeout: false,
  });
}

/** True when retry logic should attempt another request */
export function isRetryableProviderError(err: unknown): boolean {
  return err instanceof ProviderError && err.retryable;
}
