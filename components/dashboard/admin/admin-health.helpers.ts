import type { IdentifiedServiceCheck, ServiceId } from '@/types/health';

/** What the dashboard knows about `/api/health`: loading, the checks, or a failed request. */
export type AdminHealthState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; services: IdentifiedServiceCheck[] };

export type HealthHeadline =
  | { kind: 'loading' }
  | { kind: 'unknown' }
  | { kind: 'ok' }
  | { kind: 'attention'; count: number }
  | { kind: 'outage'; ids: ServiceId[] };

/** Unconfigured services are not a problem and are left out of every count. */
export const configuredServices = (services: IdentifiedServiceCheck[]) =>
  services.filter((s) => s.status !== 'unconfigured');

/**
 * The page verdict, counted from the service checks: an outage beats a
 * slowdown, a slowdown beats "all good". Counts and ids only; the words live in messages/.
 */
export const summarizeHealth = (state: AdminHealthState): HealthHeadline => {
  if (state.status === 'loading') return { kind: 'loading' };
  if (state.status === 'failed') return { kind: 'unknown' };
  const services = configuredServices(state.services);
  const failing = services.filter((s) => s.status === 'error');
  if (failing.length > 0) return { kind: 'outage', ids: failing.map((s) => s.id) };
  const slow = services.filter((s) => s.status === 'degraded');
  return slow.length > 0 ? { kind: 'attention', count: slow.length } : { kind: 'ok' };
};

/** Latency as a number and a unit key: under a second in ms, otherwise in seconds. */
export const latencyParts = (ms: number): { value: number; unit: 'ms' | 's' } =>
  ms < 1000
    ? { value: Math.round(ms), unit: 'ms' }
    : { value: Math.round(ms / 100) / 10, unit: 's' };
