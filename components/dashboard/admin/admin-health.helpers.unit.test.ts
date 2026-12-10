import type { IdentifiedServiceCheck } from '@/types/health';

import { latencyParts, summarizeHealth } from './admin-health.helpers';

const check = (
  id: IdentifiedServiceCheck['id'],
  status: IdentifiedServiceCheck['status']
): IdentifiedServiceCheck => ({
  id,
  name: id,
  status,
  messageCode: 'ok',
  checkedAt: '2026-12-09T10:00:00.000Z',
});

describe('summarizeHealth', () => {
  it('is loading until the request finishes', () => {
    expect(summarizeHealth({ status: 'loading' })).toEqual({ kind: 'loading' });
  });

  it('says all is well when every configured service is healthy', () => {
    const services = [check('supabase_remote', 'healthy'), check('spotify', 'unconfigured')];
    expect(summarizeHealth({ status: 'ready', services })).toEqual({ kind: 'ok' });
  });

  it('counts slowdowns', () => {
    const services = [
      check('supabase_remote', 'healthy'),
      check('email_smtp', 'degraded'),
      check('openrouter', 'degraded'),
    ];
    expect(summarizeHealth({ status: 'ready', services })).toEqual({ kind: 'attention', count: 2 });
  });

  it('puts an outage before a slowdown and names the failing services', () => {
    const services = [check('email_smtp', 'degraded'), check('supabase_remote', 'error')];
    expect(summarizeHealth({ status: 'ready', services })).toEqual({
      kind: 'outage',
      ids: ['supabase_remote'],
    });
  });

  it('does not guess when the check itself failed', () => {
    expect(summarizeHealth({ status: 'failed' })).toEqual({ kind: 'unknown' });
  });
});

describe('latencyParts', () => {
  it('uses milliseconds under a second and seconds above', () => {
    expect(latencyParts(42)).toEqual({ value: 42, unit: 'ms' });
    expect(latencyParts(1840)).toEqual({ value: 1.8, unit: 's' });
  });
});
