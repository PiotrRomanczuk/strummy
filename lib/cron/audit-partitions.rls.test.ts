/**
 * The dispatcher's audit_log partition job on the real database: service_role
 * may run the function through PostgREST, a run with nothing to create is a
 * no-op, and nobody else may call either function. What the functions
 * themselves do is covered in
 * lib/testing/rls/__tests__/audit-log-partitions.rls.test.ts.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { AUDIT_PARTITION_MONTHS_AHEAD, ensureAuditPartitions } from './audit-partitions';

describeIfRls('ensureAuditPartitions', () => {
  it('runs on the database, also twice in a row', async () => {
    const done = { monthsAhead: AUDIT_PARTITION_MONTHS_AHEAD };
    await expect(ensureAuditPartitions()).resolves.toEqual(done);
    await expect(ensureAuditPartitions()).resolves.toEqual(done);
  });
});

describeIfRls('audit_log partition functions — only service_role may call them', () => {
  let fx: TwoTeacherFixture;
  let callers: Record<'anon' | 'teacher' | 'student', SupabaseClient>;

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    fx = await seedTwoTeachers();
    callers = {
      anon: createClient(env.supabaseUrl, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      teacher: fx.teacherA.client,
      student: fx.studentA1.client,
    };
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  // A month that already has its partition: were a grant to slip back in, the
  // call would change nothing and the test would still fail.
  it.each(['anon', 'teacher', 'student'] as const)('refuses %s', async (caller) => {
    const create = await callers[caller].rpc('create_audit_log_partition', {
      year: 2027,
      month: 1,
    });
    expect(create.error?.code).toBe('42501');

    const ensure = await callers[caller].rpc('ensure_audit_partitions', { months_ahead: 1 });
    expect(ensure.error?.code).toBe('42501');
  });
});
