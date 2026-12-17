/**
 * createRlsUser against the dev stack: an account an earlier run left behind
 * with the same tag must not block the next run. A cancelled CI run never
 * reaches teardown, and global setup sweeps leftovers only after two hours.
 * 2026-12-03: fixed addresses (`rls-student-billing-parent@…`) failed 24 tests
 * in 4 suites on every run in between.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import { createRlsUser, createServiceClient, describeIfRls, RLS_EMAIL_DOMAIN } from '../index';

describeIfRls('createRlsUser', () => {
  let service: SupabaseClient;
  const created: string[] = [];

  beforeAll(() => {
    service = createServiceClient();
  });

  afterAll(async () => {
    const results = await Promise.all(created.map((id) => service.auth.admin.deleteUser(id)));
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error(`deleteUser failed: ${failed.error.message}`);
  });

  it('creates a new account for a tag whose earlier account is still there', async () => {
    const leftover = await createRlsUser(service, 'student', 'seed-user-repeat');
    created.push(leftover.userId);
    const next = await createRlsUser(service, 'student', 'seed-user-repeat');
    created.push(next.userId);

    expect(next.email).not.toBe(leftover.email);
    expect(next.userId).not.toBe(leftover.userId);
    expect(next.email.endsWith(`@${RLS_EMAIL_DOMAIN}`)).toBe(true);
  });
});
