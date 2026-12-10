import type { ServiceCheck, ServiceStatus } from '@/types/health';
import { countByStatus, formatLatency, sortServicesByProblem } from './service-status.helpers';

const svc = (name: string, status: ServiceStatus): ServiceCheck => ({
  name,
  status,
  checkedAt: '2026-12-09T18:24:05.000Z',
});

describe('sortServicesByProblem', () => {
  it('puts errors first, then degraded, unconfigured, healthy; stable within a group', () => {
    const sorted = sortServicesByProblem([
      svc('a', 'healthy'),
      svc('b', 'unconfigured'),
      svc('c', 'degraded'),
      svc('d', 'error'),
      svc('e', 'healthy'),
    ]);
    expect(sorted.map((s) => s.name)).toEqual(['d', 'c', 'b', 'a', 'e']);
  });

  it('does not mutate its input', () => {
    const input = [svc('a', 'healthy'), svc('b', 'error')];
    sortServicesByProblem(input);
    expect(input.map((s) => s.name)).toEqual(['a', 'b']);
  });
});

describe('countByStatus', () => {
  it('counts every status, including zeros', () => {
    expect(countByStatus([svc('a', 'healthy'), svc('b', 'healthy'), svc('c', 'error')])).toEqual({
      healthy: 2,
      degraded: 0,
      error: 1,
      unconfigured: 0,
    });
  });
});

describe('formatLatency', () => {
  it('uses ms below one second and seconds above', () => {
    expect(formatLatency(42, 'pl')).toBe('42 ms');
    expect(formatLatency(1812, 'pl')).toBe('1,8 s');
  });
});
