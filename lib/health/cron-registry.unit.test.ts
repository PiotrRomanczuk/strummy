import fs from 'fs';
import path from 'path';

import { CRON_REGISTRY } from './cron-registry';

/** Job names the dispatcher runs, read from its source (`name: 'x'` entries). */
function dispatcherJobNames(): string[] {
  const source = fs.readFileSync(
    path.join(process.cwd(), 'app/api/cron/dispatcher/route.ts'),
    'utf8'
  );
  return [...source.matchAll(/name: '([a-z-]+)'/g)].map((match) => match[1]);
}

describe('CRON_REGISTRY', () => {
  it('lists each job once, with a five-field cron schedule', () => {
    const paths = CRON_REGISTRY.map((job) => job.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const job of CRON_REGISTRY) {
      expect(job.schedule.split(' ')).toHaveLength(5);
      expect(job.name.length).toBeGreaterThan(0);
    }
  });

  it('has Vercel run only the dispatcher; every other job goes through it', () => {
    const vercel = CRON_REGISTRY.filter((job) => job.trigger === 'vercel-cron');
    expect(vercel.map((job) => job.path)).toEqual(['/api/cron/dispatcher']);
  });

  it('shows the in-process inFakt job the dispatcher runs', () => {
    expect(dispatcherJobNames()).toContain('billing-invoices');
    expect(CRON_REGISTRY).toContainEqual({
      path: '/api/cron/dispatcher#billing-invoices',
      schedule: '0 6 * * *',
      name: 'inFakt Invoices',
      trigger: 'via-dispatcher',
    });
  });

  it('shows the in-process package expiry job the dispatcher runs', () => {
    expect(dispatcherJobNames()).toContain('billing-package-expiry');
  });

  it('shows the in-process audit_log partition job the dispatcher runs', () => {
    expect(dispatcherJobNames()).toContain('ensure-audit-partitions');
    expect(CRON_REGISTRY).toContainEqual({
      path: '/api/cron/dispatcher#ensure-audit-partitions',
      schedule: '0 6 * * *',
      name: 'Audit Log Partitions',
      trigger: 'via-dispatcher',
    });
  });
});
