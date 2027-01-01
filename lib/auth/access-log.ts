import 'server-only';
import { logger } from '@/lib/logger';
import { clientIpFrom, currentClientIp } from './client-ip';
import { createRefusalThrottle } from './refusal-throttle';

// What the two gates (`withApiAuth`, `action-auth`) write about a call:
//   - info, every call: server log only (`system_logs` takes warn and error);
//   - warn, a refusal: also `system_logs`, throttled (`refusal-throttle.ts`).
// Never the body, the query string, an e-mail address or a key: they hold
// students' data. Logging must not break the call, so nothing here throws.

export type RefusalReason =
  'unauthenticated' | 'api-key-not-accepted' | 'no-profile' | 'inactive' | 'demo-write' | 'role';

export type Refusal = {
  reason: RefusalReason;
  /** `profiles.id`, when the gate got far enough to know it. */
  profileId?: string;
  via?: 'api-key' | 'session';
};

type RefusalLine = Refusal & {
  method?: string;
  path?: string;
  action?: string;
  status: number;
  requestId?: string;
  /** Only when there is no profile to name. */
  ip?: string;
};

const throttle = createRefusalThrottle<RefusalLine>();
const ID_SEGMENT = /\/(?:[0-9a-f]{8}-[0-9a-f-]{27}|\d+)(?=\/|$)/gi;

function writeRefusal(target: string, line: RefusalLine): void {
  const who = line.profileId ?? line.ip ?? 'unknown';
  const { first, summaries } = throttle(`${who}|${target}|${line.status}`, line);
  if (first) {
    const { repeatedBefore } = first;
    logger.warn('Access refused', { ...line, ...(repeatedBefore > 0 && { repeatedBefore }) });
  }
  for (const { line: earlier, repeated } of summaries) {
    // Written from inside somebody else's request: blank out that caller.
    const nobody = { requestId: undefined, userId: undefined, profileId: undefined };
    logger.warn('Access refused, repeats', { ...nobody, role: undefined, ...earlier, repeated });
  }
}

function neverThrow(write: () => void): void {
  try {
    write();
  } catch {
    // A lost log line is better than a failed request.
  }
}

export function logRouteRefusal(
  request: Request,
  requestId: string,
  status: number,
  refusal: Refusal
): void {
  neverThrow(() => {
    const path = new URL(request.url).pathname;
    // One scan over many ids is one thing that happened, not one line per id.
    const target = `${request.method} ${path.replace(ID_SEGMENT, '/[id]')}`;
    const ip = refusal.profileId ? {} : { ip: clientIpFrom(request.headers) };
    writeRefusal(target, { method: request.method, path, status, requestId, ...refusal, ...ip });
  });
}

/** `action` is the server action's name; the status is what a route would answer. */
export async function logActionRefusal(
  action: string,
  status: 401 | 403,
  refusal: Refusal
): Promise<void> {
  const ip = refusal.profileId ? {} : { ip: await currentClientIp() };
  neverThrow(() => writeRefusal(`action ${action}`, { action, status, ...refusal, ...ip }));
}

type RouteCall = {
  startedAt: number;
  /** Unset when the handler left through Next's redirect() or notFound(). */
  status?: number;
  caller?: { profileId?: string; userId?: string; role?: string; via?: string };
};

export function logRouteCall(request: Request, { startedAt, status, caller }: RouteCall): void {
  neverThrow(() =>
    logger.info('API request', {
      ...caller,
      method: request.method,
      path: new URL(request.url).pathname,
      status: status ?? 'redirect',
      durationMs: Date.now() - startedAt,
    })
  );
}

export type ActionOutcome = 'ok' | 'denied' | 'error' | 'redirect';

export function logActionCall(action: string, outcome: ActionOutcome, startedAt: number): void {
  neverThrow(() =>
    logger.info('Server action', { action, outcome, durationMs: Date.now() - startedAt })
  );
}
