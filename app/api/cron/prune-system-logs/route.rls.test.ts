/**
 * Which system_logs rows the cleanup deletes, on the real database: warnings and
 * below after 30 days, errors after 90, and no others.
 *
 * The clock is set to 2001, so no real row of a shared database is old enough. It is
 * the same moment in every run: a run beside this one may delete our old rows first,
 * never one we expect to keep. So the number the job reports is compared with what
 * the database answered to this run, not with the number of rows made here.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { actAsAnonymous, createServiceClient, describeIfRls, seedRow } from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import { GET } from './route';

const SECRET = 'rls-logs-job';
const NOW = new Date('2001-06-30T03:30:00Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** The job counts calendar days, and the clocks may change in between. */
const MARGIN = 2 * HOUR;

describeIfRls('prune-system-logs', () => {
  const db = createServiceClient();
  const savedEnv = { ...process.env };
  const ids: string[] = [];

  const logged = async (level: 'debug' | 'info' | 'warn' | 'error', age: number) => {
    const id = await seedRow(db, 'system_logs', {
      level,
      prefix: 'rls-prune',
      message: 'RLS prune row',
      occurred_at: new Date(NOW.getTime() - age).toISOString(),
    });
    ids.push(id);
    return id;
  };
  const stillThere = async () => {
    const { data, error } = await db.from('system_logs').select('id').in('id', ids);
    if (error) throw new Error(`read system_logs failed: ${error.message}`);
    return data.map((row) => row.id).sort();
  };
  const run = (authorization = `Bearer ${SECRET}`) =>
    GET(new Request('http://localhost/api/cron/prune-system-logs', { headers: { authorization } }));
  const failing = (code: string) =>
    withFailingRequest({ method: 'DELETE', table: 'system_logs', code }, () => run());

  beforeAll(() => {
    actAsAnonymous(); // points the app at the test stack; a cron has no session
  });

  beforeEach(() => {
    process.env.CRON_SECRET = SECRET;
    // Every case, so that none of them can reach a real row.
    jest.useFakeTimers({ now: NOW, advanceTimers: true });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  afterAll(async () => {
    process.env = savedEnv;
    const { error } = await db.from('system_logs').delete().in('id', ids);
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  });

  it('deletes warnings and below after 30 days and errors after 90, and reports how many', async () => {
    for (const level of ['debug', 'info', 'warn'] as const) await logged(level, 30 * DAY + MARGIN);
    await logged('error', 90 * DAY + MARGIN);
    const kept = [
      await logged('warn', 30 * DAY - MARGIN),
      await logged('error', 30 * DAY + MARGIN),
      await logged('error', 90 * DAY - MARGIN),
    ];

    const deleted: number[] = [];
    const real = global.fetch;
    const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      const answer = await real(input, init);
      if (init?.method === 'DELETE') deleted.push((await answer.clone().json()).length);
      return answer;
    });
    const response = await run().finally(() => spy.mockRestore());

    expect(response.status).toBe(200);
    expect(await stillThere()).toEqual(kept.sort());
    expect(deleted).toHaveLength(2);
    expect(await response.json()).toMatchObject({
      success: true,
      deletedCount: deleted[0] + deleted[1],
      warn: { deleted: deleted[0], retentionDays: 30 },
      error: { deleted: deleted[1], retentionDays: 90 },
    });
  });

  it.each([
    ['without a secret', ''],
    ['with a wrong secret', 'Bearer wrong'],
  ])('answers 401 %s and sends nothing to the database', async (_how, authorization) => {
    const request = jest.spyOn(global, 'fetch');
    const response = await run(authorization);

    expect(response.status).toBe(401);
    expect(request).not.toHaveBeenCalled();
    request.mockRestore();
  });

  it('skips, and does not fail, when the table is absent', async () => {
    const response = await failing('42P01');

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, skipped: true });
  });

  it('reports a failed delete without its details', async () => {
    expect(await (await failing('08006')).json()).toEqual({
      success: false,
      error: 'Internal server error',
    });
  });
});
