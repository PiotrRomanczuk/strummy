/**
 * RLS-real coverage for `job_leases` (migration 20261203121000), the mutex
 * that keeps two notification-queue drains from sending the same mail
 * (lib/notifications/queue-drain.ts, PR #1230 review).
 *
 * Proves on a real database what the unit test can only stand in for:
 *   - of many simultaneous acquire calls exactly one wins,
 *   - only the holder can release, and a released lease can be taken again,
 *   - an expired lease is taken over, an unexpired one is not,
 *   - anon and a signed-in student can neither call the functions nor read
 *     the table.
 *
 * Each test uses its own lease name and deletes it afterwards.
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('job_leases — one drain at a time', () => {
  let fx: TwoTeacherFixture;
  let anon: SupabaseClient;
  const names: string[] = [];

  const leaseName = () => {
    const name = `rls-test-lease-${randomUUID()}`;
    names.push(name);
    return name;
  };

  const acquire = async (name: string, holder: string, ttl = 600) => {
    const { data, error } = await fx.service.rpc('try_acquire_job_lease', {
      p_name: name,
      p_holder: holder,
      p_ttl_seconds: ttl,
    });
    if (error) throw new Error(`acquire failed: ${error.message}`);
    return data as boolean;
  };

  const release = async (name: string, holder: string) => {
    const { data, error } = await fx.service.rpc('release_job_lease', {
      p_name: name,
      p_holder: holder,
    });
    if (error) throw new Error(`release failed: ${error.message}`);
    return data as boolean;
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (names.length) await fx?.service.from('job_leases').delete().in('name', names);
    await fx?.cleanup();
  });

  it('gives the lease to exactly one of ten simultaneous callers', async () => {
    const name = leaseName();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => acquire(name, randomUUID()))
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('lets only the holder release, then hands the lease to the next caller', async () => {
    const name = leaseName();
    const holder = randomUUID();
    expect(await acquire(name, holder)).toBe(true);
    expect(await acquire(name, randomUUID())).toBe(false);

    expect(await release(name, randomUUID())).toBe(false);
    expect(await acquire(name, randomUUID())).toBe(false);

    expect(await release(name, holder)).toBe(true);
    expect(await acquire(name, randomUUID())).toBe(true);
  });

  it('takes over an expired lease, and the old holder can no longer release it', async () => {
    const name = leaseName();
    const stale = randomUUID();
    expect(await acquire(name, stale, 1)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 1_500));

    const next = randomUUID();
    expect(await acquire(name, next)).toBe(true);
    expect(await release(name, stale)).toBe(false);
    expect(await acquire(name, randomUUID())).toBe(false);
    expect(await release(name, next)).toBe(true);
  });

  it('rejects a non-positive ttl', async () => {
    const { error } = await fx.service.rpc('try_acquire_job_lease', {
      p_name: leaseName(),
      p_holder: randomUUID(),
      p_ttl_seconds: 0,
    });
    expect(error?.code).toBe('22023');
  });

  it.each([
    ['try_acquire_job_lease', { p_name: 'x', p_holder: randomUUID(), p_ttl_seconds: 60 }],
    ['release_job_lease', { p_name: 'x', p_holder: randomUUID() }],
  ])('refuses %s to anon and to a student', async (fn, args) => {
    const asAnon = await anon.rpc(fn, args);
    expect(asAnon.error).not.toBeNull();
    const asStudent = await fx.studentA1.client.rpc(fn, args);
    expect(asStudent.error).not.toBeNull();
  });

  it('hides the table from anon and a student', async () => {
    const asAnon = await anon.from('job_leases').select('name').limit(1);
    expect(asAnon.data ?? []).toHaveLength(0);
    const asStudent = await fx.studentA1.client.from('job_leases').select('name').limit(1);
    expect(asStudent.data ?? []).toHaveLength(0);
  });
});
