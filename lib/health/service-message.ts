/**
 * Stable keys for `/api/health`: which service a check is (`id`) and what its
 * message says (`messageCode` + `messageParams`), so the admin UI can show
 * them in any language. The checkers keep producing their English `name` and
 * `message` unchanged — the debug page shows those.
 */
import type {
  HealthMessageCode,
  HealthMessageParams,
  IdentifiedServiceCheck,
  ServiceCheck,
  ServiceId,
} from '@/types/health';

/** Order of the checks in the route's `Promise.allSettled`. */
export const SERVICE_IDS: readonly ServiceId[] = [
  'supabase_local',
  'supabase_remote',
  'spotify',
  'google_calendar',
  'google_drive',
  'email_smtp',
  'openrouter',
  'ollama',
];

type Described = { messageCode: HealthMessageCode; messageParams?: HealthMessageParams };

const num = (match: RegExpMatchArray | null) => (match ? Number(match[1]) : undefined);

/** Reads the code out of the message the checkers in `checkers.ts` write. */
export function describeMessage(check: Pick<ServiceCheck, 'status' | 'message'>): Described {
  const message = check.message ?? '';
  if (check.status === 'unconfigured') {
    return {
      messageCode: /not running/i.test(message) ? 'not_running_optional' : 'not_configured',
    };
  }
  if (check.status === 'healthy') {
    const count = num(message.match(/^(\d+) models? available/));
    return count === undefined
      ? { messageCode: 'ok' }
      : { messageCode: 'models_available', messageParams: { count } };
  }
  const failures = num(message.match(/Circuit breaker open \((\d+) failures?\)/));
  if (failures !== undefined) return { messageCode: 'circuit_open', messageParams: { failures } };
  const ms = num(message.match(/Timeout after (\d+)ms/));
  if (ms !== undefined) return { messageCode: 'timeout', messageParams: { ms } };
  const status = num(message.match(/HTTP (\d{3})/));
  if (status !== undefined) return { messageCode: 'http_error', messageParams: { status } };
  return { messageCode: 'unreachable' };
}

export function identifyCheck(id: ServiceId, check: ServiceCheck): IdentifiedServiceCheck {
  return { ...check, id, ...describeMessage(check) };
}

/** A checker that threw instead of returning — the route's fallback row. */
export function failedCheck(id: ServiceId, reason: unknown): IdentifiedServiceCheck {
  return {
    id,
    name: 'Unknown',
    status: 'error',
    message: String(reason),
    messageCode: 'check_failed',
    checkedAt: new Date().toISOString(),
  };
}
