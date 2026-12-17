/**
 * runOncePerWindow against the real dev database (cron_runs). The "send" is a
 * jest.fn — the mail provider is the only fake. Each test uses its own job
 * name with a unique token; every row it writes is deleted by that name.
 */

import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describeIfRls, readRlsEnv } from '@/lib/testing/rls';
import { isoWeekWindowKey, runOncePerWindow } from './once-per-window';

describeIfRls('runOncePerWindow — one mail per window, kept in cron_runs', () => {
  let service: ReturnType<typeof createClient>;
  const names: string[] = [];

  beforeAll(() => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS test env missing');
    service = createClient(env.supabaseUrl, env.serviceRoleKey, {
      auth: { persistSession: false },
    });
  });

  function uniqueName() {
    const name = `test-${randomUUID()}`;
    names.push(`mail:${name}`);
    return name;
  }

  afterAll(async () => {
    if (names.length > 0) await service.from('cron_runs').delete().in('job', names);
  });

  it('sends once; a rerun in the same window is skipped, the next window sends again', async () => {
    const name = uniqueName();
    const send = jest.fn().mockResolvedValue({ success: true });
    const run = (windowKey: string) =>
      runOncePerWindow({ name, windowKey, send, isSent: (r) => r.success }, service as never);

    expect(await run('2026-12-07')).toEqual({ skipped: false, result: { success: true } });
    expect(await run('2026-12-07')).toEqual({ skipped: true, reason: 'already_sent' });
    expect(await run('2026-12-08')).toMatchObject({ skipped: false });
    expect(send).toHaveBeenCalledTimes(2);

    const { data } = await service
      .from('cron_runs')
      .select('status, window_key')
      .eq('job', `mail:${name}`)
      .order('started_at');
    expect(data?.map((r) => r.status)).toEqual(['success', 'skipped', 'success']);
  });

  it('a failed send is retried by the next run of the window', async () => {
    const name = uniqueName();
    const send = jest
      .fn()
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true });
    const run = () =>
      runOncePerWindow(
        { name, windowKey: '2026-12-07', send, isSent: (r) => r.success },
        service as never
      );

    expect(await run()).toEqual({ skipped: false, result: { success: false } });
    expect(await run()).toEqual({ skipped: false, result: { success: true } });
    expect(await run()).toEqual({ skipped: true, reason: 'already_sent' });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('two runs started together send once', async () => {
    const name = uniqueName();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const send = jest.fn(async () => {
      await gate;
      return { success: true };
    });
    const run = () =>
      runOncePerWindow(
        { name, windowKey: '2026-12-07', send, isSent: (r) => r.success },
        service as never
      );

    const first = run();
    await new Promise((resolve) => setTimeout(resolve, 300));
    const second = await run();
    release();

    expect(second).toEqual({ skipped: true, reason: 'in_progress' });
    expect(await first).toMatchObject({ skipped: false });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a thrown send is recorded as error and rethrown', async () => {
    const name = uniqueName();
    const send = jest.fn().mockRejectedValue(new Error('smtp down'));
    await expect(
      runOncePerWindow(
        { name, windowKey: '2026-12-07', send, isSent: () => true },
        service as never
      )
    ).rejects.toThrow('smtp down');

    const { data } = await service
      .from('cron_runs')
      .select('status, error')
      .eq('job', `mail:${name}`);
    expect(data).toEqual([{ status: 'error', error: 'smtp down' }]);
  });

  it('isoWeekWindowKey follows ISO weeks across the year boundary', () => {
    expect(isoWeekWindowKey(new Date('2026-12-07T06:00:00Z'))).toBe('2026-W50');
    expect(isoWeekWindowKey(new Date('2027-01-01T06:00:00Z'))).toBe('2026-W53');
    expect(isoWeekWindowKey(new Date('2027-01-04T06:00:00Z'))).toBe('2027-W01');
  });
});
