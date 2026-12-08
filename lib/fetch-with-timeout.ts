/**
 * Shared server-side outgoing HTTP helper: timeout + retries for transient errors only.
 * Rule: every outgoing `fetch` on the server goes through this helper.
 */

export const DEFAULT_FETCH_TIMEOUT_MS = 10_000;
export const DEFAULT_RETRY_DELAY_MS = 500;
export const MAX_RETRY_AFTER_MS = 10_000;

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD']);

export interface FetchWithTimeoutInit extends RequestInit {
  timeoutMs?: number;
  /** Extra attempts after the first one (default 0). */
  retries?: number;
  retryDelayMs?: number;
  /** Also retry methods other than GET/HEAD. Only for calls known to be idempotent. */
  retryNonIdempotent?: boolean;
  fetchImpl?: typeof fetch;
}

export class FetchTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Request timeout after ${timeoutMs}ms`);
    this.name = 'FetchTimeoutError';
  }
}

/** Sleeps `ms`, but rejects with the signal's reason as soon as the caller aborts. */
const sleep = (ms: number, signal?: AbortSignal | null) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/** Retry-After as delay-seconds or HTTP-date; null (= use backoff) when absent or unusable. */
const parseRetryAfterMs = (response: Response, now = Date.now()): number | null => {
  const raw = response.headers.get('Retry-After')?.trim();
  if (!raw) return null;
  const delayMs = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw) - now;
  if (!Number.isFinite(delayMs) || delayMs < 0) return null;
  return Math.min(delayMs, MAX_RETRY_AFTER_MS);
};

interface AttemptResult {
  response?: Response;
  error?: unknown;
}

async function attemptOnce(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<AttemptResult> {
  const controller = new AbortController();
  const callerSignal = init.signal;
  let didTimeOut = false;

  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) onCallerAbort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

  const timer = setTimeout(() => {
    didTimeOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetchImpl(input, { ...init, signal: controller.signal });
    return { response };
  } catch (error) {
    return { error: didTimeOut ? new FetchTimeoutError(timeoutMs) : error };
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: FetchWithTimeoutInit = {}
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    retries = 0,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    retryNonIdempotent = false,
    fetchImpl = fetch,
    ...requestInit
  } = init;

  const method = (requestInit.method ?? 'GET').toUpperCase();
  const canRetry = retryNonIdempotent || IDEMPOTENT_METHODS.has(method);
  const maxAttempts = canRetry ? Math.max(0, retries) + 1 : 1;

  for (let attempt = 0; ; attempt++) {
    const { response, error } = await attemptOnce(input, requestInit, timeoutMs, fetchImpl);
    const isLast = attempt >= maxAttempts - 1;
    const callerAborted = requestInit.signal?.aborted === true;

    if (response && !(RETRYABLE_STATUSES.has(response.status) && !isLast)) return response;
    if (!response && (isLast || callerAborted)) throw error;

    const delay = response
      ? (parseRetryAfterMs(response) ?? retryDelayMs * 2 ** attempt)
      : retryDelayMs * 2 ** attempt;
    await sleep(delay, requestInit.signal);
  }
}
