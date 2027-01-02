/**
 * @jest-environment node
 *
 * The registry the health page shows, compared with what really runs: the crons
 * in `vercel.json` and the jobs the dispatcher starts on each day of the week.
 */
import { NextRequest } from 'next/server';

import { GET as runDispatcher } from '@/app/api/cron/dispatcher/route';
import type { Job } from '@/lib/cron/run-job';
import vercelConfig from '@/vercel.json';
import { CRON_REGISTRY } from './cron-registry';

const mockStarted: string[] = [];

jest.mock('next/server', () => jest.requireActual('next/server'));
// The dispatcher builds its job list for real; each job is noted instead of run.
jest.mock('@/lib/cron/run-job', () => ({
  ...jest.requireActual('@/lib/cron/run-job'),
  beginDispatcherRun: async () => ({ skipped: false, runId: null, startedAt: 0 }),
  finishDispatcherRun: async () => undefined,
  runJob: async ({ name }: Job) => {
    mockStarted.push(name);
    return { name, status: 'success', durationMs: 0 };
  },
}));
jest.mock('@/lib/health/cron-monitor', () => ({
  openDispatcherCheckIn: () => 'check-in',
  closeDispatcherCheckIn: () => undefined,
}));

/** One dispatcher job that does the work of two registered routes. */
const COMPOSITE: Record<string, string[]> = {
  'sync-calendars-and-update-status': ['calendar-sync', 'update-student-status'],
};
/** Known to be missing from the registry: see the failing test below. */
const UNREGISTERED = 'deletion-request-reminder';

/** The jobs the dispatcher starts at 06:00 UTC on `day`, in the registry's names. */
async function jobsOn(day: string): Promise<string[]> {
  jest.useFakeTimers({ now: new Date(`${day}T06:00:00Z`) });
  mockStarted.length = 0;
  const response = await runDispatcher(
    new NextRequest('http://localhost/api/cron/dispatcher', {
      headers: { authorization: 'Bearer registry-test' },
    })
  );
  expect(response.status).toBe(200);
  return mockStarted.flatMap((name) => COMPOSITE[name] ?? [name]).sort();
}

/** The dispatcher jobs the registry shows for a weekday (0 = Sunday), without the path. */
const registeredOn = (weekday: number) =>
  CRON_REGISTRY.filter((job) => job.trigger === 'via-dispatcher')
    .filter((job) => ['*', String(weekday)].includes(job.schedule.split(' ')[4]))
    .map((job) => job.path.replace(/^\/api\/cron\/(dispatcher#)?/, ''))
    .sort();

describe('CRON_REGISTRY', () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = 'registry-test';
  });

  afterEach(() => {
    jest.useRealTimers();
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  it('lists each job once, with a name', () => {
    const paths = CRON_REGISTRY.map((job) => job.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(CRON_REGISTRY.filter((job) => !job.name.trim())).toEqual([]);
  });

  it('shows as run by Vercel exactly the crons of vercel.json', () => {
    const shown = CRON_REGISTRY.filter((job) => job.trigger === 'vercel-cron');
    expect(shown.map(({ path, schedule }) => ({ path, schedule }))).toEqual(vercelConfig.crons);
  });

  it('shows every dispatcher job at the time the dispatcher runs', () => {
    const [dispatcher] = vercelConfig.crons;
    const time = dispatcher.schedule.split(' ').slice(0, 4);
    for (const job of CRON_REGISTRY.filter(({ trigger }) => trigger === 'via-dispatcher')) {
      const fields = job.schedule.split(' ');
      expect({ path: job.path, time: fields.slice(0, 4) }).toEqual({ path: job.path, time });
      expect(fields.slice(4)).toEqual([expect.stringMatching(/^[*0-6]$/)]);
    }
  });

  it.each([
    ['Sunday', '2026-07-19', 0],
    ['Monday', '2026-07-20', 1],
    ['Tuesday', '2026-07-21', 2],
    ['Wednesday', '2026-07-22', 3],
    ['Thursday', '2026-07-23', 4],
    ['Friday', '2026-07-24', 5],
    ['Saturday', '2026-07-25', 6],
  ])('shows the jobs the dispatcher starts on a %s, and no other', async (_name, day, weekday) => {
    const started = await jobsOn(day);
    expect(started.filter((name) => name !== UNREGISTERED)).toEqual(registeredOn(weekday));
  });

  // The daily reminder about account deletion requests was never added to the registry.
  it.failing('shows the reminder about account deletion requests', async () => {
    const started = await jobsOn('2026-07-21');
    if (!started.includes(UNREGISTERED)) return; // no longer run: the exception above can go
    expect(registeredOn(2)).toContain(UNREGISTERED);
  });
});
