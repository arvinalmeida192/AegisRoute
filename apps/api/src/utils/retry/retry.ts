// =============================================================
// apps/api/src/utils/retry/retry.ts
// AegisRoute — Retry with exponential backoff
//
// Policy:
//   Retry on: network failures, 5xx, 429
//   Never retry: 4xx validation, auth failures, malformed requests
//
// Usage:
//   const result = await withRetry(() => fetchSomething(), {
//     maxAttempts: 3,
//     baseDelayMs: 200,
//   });
// =============================================================

import { isRetryableProviderError } from '../errors/provider-error.js';

export interface RetryOptions {
  /** Maximum total attempts (including the first). Default: 3 */
  maxAttempts?: number;
  /** Initial delay before the second attempt in ms. Default: 200 */
  baseDelayMs?: number;
  /** Multiplier applied on each retry. Default: 2 (exponential) */
  backoffFactor?: number;
  /** Hard cap on the delay per attempt in ms. Default: 5000 */
  maxDelayMs?: number;
  /** Optional jitter fraction (0–1). Default: 0.2 */
  jitter?: number;
}

const DEFAULTS: Required<RetryOptions> = {
  maxAttempts: 3,
  baseDelayMs: 200,
  backoffFactor: 2,
  maxDelayMs: 5_000,
  jitter: 0.2,
};

function computeDelay(attempt: number, opts: Required<RetryOptions>): number {
  const base = opts.baseDelayMs * Math.pow(opts.backoffFactor, attempt - 1);
  const capped = Math.min(base, opts.maxDelayMs);
  const jitter = capped * opts.jitter * Math.random();
  return Math.round(capped + jitter);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute `fn` up to `maxAttempts` times.
 *
 * Retries when `fn` throws a retryable ProviderError or a bare network-style
 * Error (AbortError, TypeError "fetch failed", ECONNRESET, etc.).
 * Non-retryable ProviderErrors and unexpected errors propagate immediately.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const opts = { ...DEFAULTS, ...options };

  let lastErr: unknown;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;

      const shouldRetry =
        isRetryableProviderError(err) || isRetryableNetworkError(err);

      if (!shouldRetry || attempt === opts.maxAttempts) {
        throw err;
      }

      const delay = computeDelay(attempt, opts);
      await sleep(delay);
    }
  }

  // Should be unreachable, but TypeScript needs the throw.
  throw lastErr;
}

/** Identify bare network errors that warrant a retry */
function isRetryableNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const name = err.name;
  const msg = err.message.toLowerCase();
  return (
    name === 'AbortError' ||
    name === 'FetchError' ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('fetch failed') ||
    msg.includes('network error')
  );
}
