// =============================================================
// apps/api/src/lib/http/http-client.ts
// AegisRoute — Shared HTTP client
//
// Provides:
//   - per-request AbortController timeout
//   - structured error mapping → ProviderError
//   - secret redaction from logs
//   - standard Accept / User-Agent headers
// =============================================================

import {
  makeNetworkError,
  makeTimeoutError,
  makeUpstreamError,
  ProviderError,
  type ProviderName,
} from '../../utils/errors/provider-error.js';

export interface HttpRequestOptions {
  /** AbortSignal from an external controller (optional) */
  signal?: AbortSignal;
  /** Timeout in milliseconds. Overrides any external signal. */
  timeoutMs?: number;
  /** Extra headers merged on top of defaults */
  headers?: Record<string, string>;
  /** Query params appended to the URL */
  params?: Record<string, string | number | boolean>;
}

export interface HttpResponse<T> {
  data: T;
  statusCode: number;
}

const DEFAULT_HEADERS: Record<string, string> = {
  Accept: 'application/json',
  'User-Agent': 'AegisRoute/2.0 (routing-platform)',
};

/**
 * Perform a GET request and parse the JSON body.
 * Throws a ProviderError on non-2xx, timeout, or network failure.
 */
export async function httpPost<T>(
  provider: ProviderName,
  url: string,
  body: string | Record<string, unknown>,
  opts: HttpRequestOptions = {},
): Promise<HttpResponse<T>> {
  const fullUrl = opts.params ? appendParams(url, opts.params) : url;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (opts.timeoutMs) {
    timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  }

  if (opts.signal) {
    opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const headers = {
    ...DEFAULT_HEADERS,
    'Content-Type': 'application/json',
    ...(opts.headers ?? {}),
  };

  const safeUrl = redactSecrets(fullUrl);
  const payload = typeof body === 'string' ? body : JSON.stringify(body);

  try {
    const response = await fetch(fullUrl, {
      method: 'POST',
      headers,
      body: payload,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw makeUpstreamError(provider, response.status);
    }

    const data = (await response.json()) as T;
    return { data, statusCode: response.status };
  } catch (err) {
    if (isAbortError(err) && opts.timeoutMs) {
      throw makeTimeoutError(provider, safeUrl);
    }
    if (err instanceof ProviderError) throw err;
    if (err instanceof Error) throw makeNetworkError(provider, err);
    throw err;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function httpGet<T>(
  provider: ProviderName,
  url: string,
  opts: HttpRequestOptions = {},
): Promise<HttpResponse<T>> {
  const fullUrl = opts.params ? appendParams(url, opts.params) : url;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  if (opts.timeoutMs) {
    timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  }

  // Merge an external signal if supplied
  if (opts.signal) {
    opts.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const headers = { ...DEFAULT_HEADERS, ...(opts.headers ?? {}) };

  // Redact secrets from debug logs
  const safeUrl = redactSecrets(fullUrl);

  try {
    const response = await fetch(fullUrl, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw makeUpstreamError(provider, response.status);
    }

    const data = (await response.json()) as T;
    return { data, statusCode: response.status };
  } catch (err) {
    if (isAbortError(err) && opts.timeoutMs) {
      throw makeTimeoutError(provider, safeUrl);
    }
    // Re-throw ProviderErrors unchanged; wrap bare network errors
    if (err instanceof ProviderError) throw err;
    if (err instanceof Error) throw makeNetworkError(provider, err);
    throw err;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

// =============================================================
// Helpers
// =============================================================

function appendParams(
  url: string,
  params: Record<string, string | number | boolean>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    qs.set(key, String(value));
  }
  return `${url}?${qs.toString()}`;
}

const SECRET_PATTERN = /([?&])(appid|key|api_key|token|access_token)=([^&]*)/gi;

function redactSecrets(url: string): string {
  return url.replace(SECRET_PATTERN, '$1$2=***');
}

function isAbortError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (err.name === 'AbortError' || err.message === 'The operation was aborted.')
  );
}
