/**
 * Which auth_events the cleanup deletes, on the real database: those older than
 * 90 days and no others. They hold addresses, so too few is as wrong as too many.
 *
 * The clock is set to 2001, so no real row of a shared database is old enough. It is
 * the same moment in every run: a run beside this one may delete our old row first,
 * never one we expect to keep. So only our rows count here, and the number the job
 * reports is checked in route.unit.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { actAsAnonymous, createServiceClient, describeIfRls, seedRow } from '@/lib/testing/rls';

import { GET } from './route';

const SECRET = 'rls-events-job';
const NOW = new Date('2001-06-30T03:30:00Z');
const HOUR = 60 * 60 * 1000;
const RETENTION = 90 * 24 * HOUR;

describeIfRls('cleanup-auth-events', () => {
  const db = createServiceClient();
  const previousSecret = process.env.CRON_SECRET;
  const ids: string[] = [];

  const event = async (age: number) => {
    const id = await seedRow(db, 'auth_events', {
      event_type: 'signin_failed',
      success: false,
      user_email: 'cleanup@example.test',
      occurred_at: new Date(NOW.getTime() - age).toISOString(),
    });
    ids.push(id);
    return id;
  };

  beforeAll(() => {
    process.env.CRON_SECRET = SECRET;
    actAsAnonymous(); // points the app at the test stack; a cron has no session
  });

  afterAll(async () => {
    jest.useRealTimers();
    process.env.CRON_SECRET = previousSecret;
    const { error } = await db.from('auth_events').delete().in('id', ids);
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  });

  it('deletes what is older than 90 days and keeps the rest', async () => {
    // A margin of two hours: the job counts calendar days, and the clocks may change in between.
    await event(RETENTION + 2 * HOUR);
    const kept = [await event(RETENTION - 2 * HOUR), await event(0)];

    jest.useFakeTimers({ now: NOW, advanceTimers: true });
    const response = await GET(
      new Request('http://localhost/api/cron/cleanup-auth-events', {
        headers: { authorization: `Bearer ${SECRET}` },
      })
    );
    jest.useRealTimers();

    expect(await response.json()).toMatchObject({ success: true, retentionDays: 90 });
    const { data, error } = await db.from('auth_events').select('id').in('id', ids);
    expect(error).toBeNull();
    expect(data!.map((row) => row.id).sort()).toEqual(kept.sort());
  });
});
