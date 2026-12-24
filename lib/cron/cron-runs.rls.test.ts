/**
 * cron_runs on the real dev database: the lock (one `running` row per job),
 * stale-run release, history fields, and who may read the table.
 *
 * Every row carries a job name unique to this run and is deleted afterwards.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { beginCronRun, finishCronRun, lastSuccessfulRun } from './cron-runs';

type ServiceClient = Parameters<typeof beginCronRun>[1];

describeIfRls('cron_runs — lock, history and access', () => {
  const token = `rls-cron-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let anon: SupabaseClient;
  let service: ServiceClient;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'cron-runs');
    const env = readRlsEnv();
    anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    service = fx.service as unknown as ServiceClient;
  }, 30_000);

  afterAll(async () => {
    await fx.service.from('cron_runs').delete().like('job', `${token}%`);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('lets one run of a job hold the lock until it finishes', async () => {
    const job = `${token}-lock`;
    const first = await beginCronRun({ job, windowKey: '2026-12-07' }, service);
    const second = await beginCronRun({ job, windowKey: '2026-12-07' }, service);
    expect(first.acquired).toBe(true);
    expect(second.acquired).toBe(false);

    if (!first.acquired) throw new Error('unreachable');
    await finishCronRun(
      {
        runId: first.runId,
        status: 'success',
        startedAt: first.startedAt,
        result: { sent: 2, rows: [{ email: 'x' }] },
      },
      service
    );
    const third = await beginCronRun({ job, windowKey: '2026-12-07' }, service);
    expect(third.acquired).toBe(true);

    const { data } = await fx.service
      .from('cron_runs')
      .select('status, duration_ms, result, finished_at')
      .eq('id', first.runId)
      .single();
    expect(data).toMatchObject({ status: 'success', result: { sent: 2 } });
    expect(data?.duration_ms).toBeGreaterThanOrEqual(0);
    expect(data?.finished_at).not.toBeNull();
  });

  it('releases a run left running past the stale limit', async () => {
    const job = `${token}-stale`;
    const { error } = await fx.service.from('cron_runs').insert({
      job,
      window_key: '2026-12-07',
      started_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    });
    expect(error).toBeNull();

    const run = await beginCronRun(
      { job, windowKey: '2026-12-07', staleAfterSeconds: 300 },
      service
    );
    expect(run.acquired).toBe(true);

    const { data } = await fx.service.from('cron_runs').select('status').eq('job', job);
    expect((data ?? []).map((r) => r.status).sort()).toEqual(['abandoned', 'running']);
  });

  describe('lastSuccessfulRun', () => {
    const job = `${token}-last`;
    const before = new Date('2026-12-07T06:00:00Z');

    const history = async (...rows: [startedAt: string, status: string, job?: string][]) => {
      const { error } = await fx.service.from('cron_runs').insert(
        rows.map(([started_at, status, name = job]) => ({
          job: name,
          window_key: started_at.slice(0, 10),
          started_at,
          status,
          finished_at: status === 'running' ? null : started_at,
        }))
      );
      expect(error).toBeNull();
    };

    it('is null for a job that has never succeeded', async () => {
      await history(['2026-12-01T06:00:00Z', 'error', `${job}-never`]);
      await expect(lastSuccessfulRun(`${job}-never`, before, service)).resolves.toBeNull();
    });

    it('is the newest success before the given moment, of this job only', async () => {
      await history(
        ['2026-12-02T06:12:00Z', 'success'],
        ['2026-12-03T06:41:00Z', 'success'],
        ['2026-12-04T06:00:00Z', 'error'],
        ['2026-12-05T06:00:00Z', 'skipped'],
        ['2026-12-05T07:00:00Z', 'abandoned'],
        ['2026-12-06T06:00:00Z', 'running'],
        ['2026-12-07T06:00:00Z', 'success'],
        ['2026-12-06T06:00:00Z', 'success', `${job}-other`]
      );
      await expect(lastSuccessfulRun(job, before, service)).resolves.toEqual(
        new Date('2026-12-03T06:41:00Z')
      );
    });

    it('answers null, and does not throw, when the history cannot be read', async () => {
      await expect(
        lastSuccessfulRun(job, before, anon as unknown as ServiceClient)
      ).resolves.toBeNull();
    });
  });

  describe('database errors', () => {
    it('throws when stale runs cannot be released (no grant)', async () => {
      const job = `${token}-no-grant`;
      await expect(
        beginCronRun({ job, windowKey: '2026-12-07' }, anon as unknown as ServiceClient)
      ).rejects.toThrow(`stale runs of ${job} could not be released`);
    });

    it('throws when the run row cannot be inserted', async () => {
      const job = `${token}-bad-parent`;
      await expect(
        beginCronRun({ job, windowKey: '2026-12-07', parentRunId: 'not-a-uuid' }, service)
      ).rejects.toThrow(`run of ${job} could not start`);

      const { data } = await fx.service.from('cron_runs').select('id').eq('job', job);
      expect(data ?? []).toHaveLength(0);
    });

    it('does not throw when a run cannot be closed', async () => {
      await expect(
        finishCronRun(
          { runId: 'not-a-uuid', status: 'error', startedAt: Date.now(), error: 'x' },
          service
        )
      ).resolves.toBeUndefined();
    });
  });

  describe('access', () => {
    let rowId: string;

    beforeAll(async () => {
      const run = await beginCronRun({ job: `${token}-access`, windowKey: '2026-12-07' }, service);
      if (!run.acquired) throw new Error('seed run not acquired');
      rowId = run.runId;
    });

    it('an admin can read the history', async () => {
      const { data, error } = await admin.client.from('cron_runs').select('id').eq('id', rowId);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    });

    it('a teacher and a student see nothing', async () => {
      for (const client of [fx.teacherA.client, fx.studentA1.client]) {
        const { data, error } = await client.from('cron_runs').select('id').eq('id', rowId);
        expect(error).toBeNull();
        expect(data ?? []).toHaveLength(0);
      }
    });

    it('anonymous callers cannot read', async () => {
      const { data } = await anon.from('cron_runs').select('id').eq('id', rowId);
      expect(data ?? []).toHaveLength(0);
    });

    it('no signed-in role can write', async () => {
      const insert = await admin.client
        .from('cron_runs')
        .insert({ job: `${token}-forged`, window_key: 'x' });
      expect(insert.error).not.toBeNull();

      await admin.client.from('cron_runs').update({ status: 'error' }).eq('id', rowId);
      const { data } = await fx.service.from('cron_runs').select('status').eq('id', rowId).single();
      expect(data?.status).toBe('running');
    });
  });
});
