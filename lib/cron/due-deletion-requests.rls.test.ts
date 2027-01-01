/**
 * Which deletion requests count as due, on the real database. The requests are
 * dated 2001 and `now` with them, so no other row of the shared stack counts.
 * Nothing is mailed: only the count is called.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import { anonymizedEmailFor } from '@/lib/auth/account-deletion.constants';
import { createServiceClient, describeIfRls, readRlsEnv, seedRow } from '@/lib/testing/rls';

import { countDueDeletionRequests } from './due-deletion-requests';

const NOW = new Date('2001-03-31T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

describeIfRls('deletion requests near or past their term', () => {
  const service = createServiceClient();
  const ids: string[] = [];

  const request = async (age: number, isDone = false) => {
    const id = randomUUID();
    ids.push(id);
    await seedRow(service, 'profiles', {
      id,
      email: isDone ? anonymizedEmailFor(id) : `rls-deletion-${id}@example.com`,
      full_name: `RLS deletion ${id}`,
      is_student: true,
      is_shadow: true,
      is_development: true,
      deletion_requested_at: daysAgo(age),
    });
  };

  afterAll(async () => {
    if (ids.length === 0) return;
    const { error } = await service.from('profiles').delete().in('id', ids);
    expect(error).toBeNull();
  });

  it('counts open ones from seven days before the term, done ones never', async () => {
    const count = () => countDueDeletionRequests(NOW, service as never);
    expect(await count()).toEqual({ overdue: 0, dueSoon: 0 });
    await request(22);
    expect(await count()).toEqual({ overdue: 0, dueSoon: 0 });
    await request(24);
    await request(31);
    await request(40, true);
    expect(await count()).toEqual({ overdue: 1, dueSoon: 1 });
  });

  it('throws when the count is refused, so that the day stays open', async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    const stranger = createClient(env.supabaseUrl, 'not-a-key', {
      auth: { persistSession: false },
    });
    await expect(countDueDeletionRequests(NOW, stranger as never)).rejects.toThrow(
      'Could not count the deletion requests'
    );
  });
});
