/**
 * The checklist of a carried-out deletion request on the real database
 * (OpenProject #1882): a request with real outside ids (a calendar event, a
 * booking and an avatar), ticks that survive a stale screen and a second
 * admin, the CHECK that keeps "finished" and "outside ids gone" together, and
 * the recording function refusing a caller who is not an admin.
 *
 * Fixture: two admins, a teacher and a student back-dated 31 days with an
 * avatar address and one past lesson carrying a calendar event id and a
 * booking id. Cleanup deletes exactly these by id, also when a test fails:
 * the lesson, the link, the outcome row (restrict: it goes before the
 * profile), the auth accounts and the profiles. Only the service role may
 * delete the anonymised profile (migration 20261223200000).
 *
 * @see lib/services/account-deletion-outcome.ts
 * @see supabase/migrations/20261223190000_account_deletion_outcomes.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';

import {
  carryOutDeletionRequest,
  updateDeletionChecklist,
} from '@/app/actions/account-deletion-requests';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  signInAs,
} from '@/lib/testing/rls';
import type { Database } from '@/types/database.types';

import { readDeletionRequests } from './account-deletion-requests';
import { saveChecklist } from './account-deletion-outcome';
import type { ChecklistKey } from './account-deletion.types';

type Login = Awaited<ReturnType<typeof createRlsUser>>;
type Db = SupabaseClient<Database>;
type Loose = Record<string | symbol, unknown>;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
const tick = (key: ChecklistKey, isChecked = true) => ({ kind: 'tick', key, isChecked }) as const;

/**
 * The admin's client, with `before` run between the read and the write of
 * saveChecklist (its second query): another admin's change lands there.
 */
function withChangeBeforeWrite(client: Db, before: () => Promise<unknown>): Db {
  let queries = 0;
  const delayed = (builder: Loose): Loose =>
    new Proxy(builder, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'then') {
          return (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) =>
            before().then(() => (target as unknown as PromiseLike<unknown>).then(ok, fail));
        }
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) =>
          delayed((value as (...a: unknown[]) => Loose).apply(target, args));
      },
    });
  return new Proxy(client, {
    get(target, key) {
      if (key !== 'from') return Reflect.get(target, key);
      return (table: string) => {
        queries += 1;
        const builder = target.from(table as 'account_deletion_outcomes') as unknown as Loose;
        return queries === 2 ? delayed(builder) : builder;
      };
    },
  });
}

describeIfRls('account-deletion checklist — ticks are merged on the server', () => {
  let service: ReturnType<typeof createServiceClient>;
  const tag = `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const users: Login[] = [];
  let admin: Login;
  let admin2: Login;
  let teacher: Login;
  let due: Login;
  let linkId = '';
  let lessonId = '';
  const EVENT = `ev-${tag}`;
  const BOOKING = `bk-${tag}`;
  const AVATAR = `https://example.invalid/avatars/${tag}.png`;

  const make = async (role: 'admin' | 'teacher' | 'student', label: string, extra = {}) => {
    const user = await createRlsUser(service, role, `${label}-${tag}`, {
      is_development: false,
      ...extra,
    });
    users.push(user);
    return user;
  };
  const stored = async () => {
    const { data, error } = await service
      .from('account_deletion_outcomes')
      .select('checked_items, external_copies, finished_at')
      .eq('profile_id', due.id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };
  const adminDb = async (who: Login) => (await signInAs(who.email, who.password)) as Db;

  beforeAll(async () => {
    service = createServiceClient();
    admin = await make('admin', 'admin');
    admin2 = await make('admin', 'admin2');
    teacher = await make('teacher', 'teacher');
    due = await make('student', 'due', { deletion_requested_at: daysAgo(31), avatar_url: AVATAR });
    linkId = await seedRow(service, 'teacher_student_links', {
      teacher_id: teacher.id,
      student_id: due.id,
    });
    lessonId = await seedRow(service, 'lessons', {
      teacher_id: teacher.id,
      student_id: due.id,
      title: `Lesson ${tag}`,
      scheduled_at: daysAgo(3),
      status: 'COMPLETED',
      google_event_id: EVENT,
      calcom_booking_id: BOOKING,
    });
  }, 120_000);

  afterAll(async () => {
    const failures: string[] = [];
    if (!service) return;
    const step = async (
      what: string,
      run: () => PromiseLike<{ error: { message: string } | null }>
    ) => {
      const { error } = await run();
      if (error) failures.push(`${what}: ${error.message}`);
    };
    const ids = users.map((u) => u.id);
    if (lessonId) await step('lesson', () => service.from('lessons').delete().eq('id', lessonId));
    if (linkId)
      await step('link', () => service.from('teacher_student_links').delete().eq('id', linkId));
    await step('outcomes', () =>
      service.from('account_deletion_outcomes').delete().in('profile_id', ids)
    );
    for (const user of users) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      // The anonymised student's account was deleted by anonymize_account.
      if (error && !/not.?found/i.test(error.message)) failures.push(`auth: ${error.message}`);
    }
    await step('profiles', () => service.from('profiles').delete().in('id', ids));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('the recording function refuses a caller who is not an admin, and nothing changes', async () => {
    const { error } = await service.rpc('carry_out_account_deletion', {
      p_profile_id: due.id,
      p_admin_id: teacher.id,
    });
    expect(error?.message).toContain('not_an_admin');
    const { data } = await service.from('profiles').select('email').eq('id', due.id).single();
    expect(data?.email).toBe(due.email);
  });

  it('carrying out returns the real outside ids, and the checklist lists them', async () => {
    await actAs(admin);
    const outcome = await carryOutDeletionRequest({ profileId: due.id });
    expect(outcome).toMatchObject({
      result: {
        status: 'anonymized',
        outcome: {
          externalCopies: {
            avatarUrl: AVATAR,
            calendarEventIds: [EVENT],
            calcomBookingIds: [BOOKING],
          },
          checkedItems: [],
        },
      },
    });
  });

  it('the CHECK refuses finishing through PostgREST while outside ids remain', async () => {
    const client = await adminDb(admin);
    const { data, error } = await client
      .from('account_deletion_outcomes')
      .update({ finished_at: new Date().toISOString() })
      .eq('profile_id', due.id)
      .select('id');
    expect(error?.code).toBe('23514');
    expect(data).toBeNull();
    expect((await stored()).finished_at).toBeNull();
  });

  it('reopened from a stale screen, one more tick keeps the earlier ones', async () => {
    await actAs(admin);
    await updateDeletionChecklist({ profileId: due.id, change: tick('calendar') });
    await updateDeletionChecklist({ profileId: due.id, change: tick('calcom') });
    // Closed and reopened: the screen shows what the list read, and only this tick goes out.
    const read = await readDeletionRequests();
    if (!('list' in read) || !read.list) throw new Error('no list');
    const row = read.list.requests.find((r) => r.profileId === due.id);
    expect(row?.outcome?.checkedItems).toEqual(['calendar', 'calcom']);
    await expect(
      updateDeletionChecklist({ profileId: due.id, change: tick('avatar') })
    ).resolves.toMatchObject({ outcome: { checkedItems: ['calendar', 'calcom', 'avatar'] } });
    expect((await stored()).checked_items).toEqual(['calendar', 'calcom', 'avatar']);
  });

  it('a second admin saving between the read and the write gets a clean failed, nothing lost', async () => {
    const other = await adminDb(admin2);
    const mine = withChangeBeforeWrite(await adminDb(admin), () =>
      saveChecklist(async () => other, due.id, tick('calcom', false))
    );
    await expect(saveChecklist(async () => mine, due.id, tick('emails'))).resolves.toEqual({
      error: 'failed',
    });
    expect((await stored()).checked_items).toEqual(['calendar', 'avatar']);
    // A retry reads the row as it is now and keeps the other admin's change.
    await expect(
      saveChecklist(async () => adminDb(admin), due.id, tick('emails'))
    ).resolves.toMatchObject({ outcome: { checkedItems: ['calendar', 'avatar', 'emails'] } });
  });

  it('two admins at once: no tick is lost, and a refused one is a clean failed', async () => {
    const [a, b] = await Promise.all([adminDb(admin), adminDb(admin2)]);
    const results = await Promise.all([
      saveChecklist(async () => a, due.id, tick('calcom')),
      saveChecklist(async () => b, due.id, tick('emails', false)),
    ]);
    for (const result of results) {
      if ('error' in result) expect(result.error).toBe('failed');
    }
    const ticks = (await stored()).checked_items;
    if ('outcome' in results[0]) expect(ticks).toContain('calcom');
    if ('outcome' in results[1]) expect(ticks).not.toContain('emails');
    expect(ticks).toEqual(expect.arrayContaining(['calendar', 'avatar']));
  });

  it('finishing uses the stored ticks and empties the outside ids', async () => {
    await actAs(admin2);
    for (const key of ['calendar', 'calcom', 'avatar', 'emails'] as const) {
      await updateDeletionChecklist({ profileId: due.id, change: tick(key) });
    }
    const finished = await updateDeletionChecklist({
      profileId: due.id,
      change: { kind: 'finish' },
    });
    expect(finished).toMatchObject({ outcome: { externalCopies: { calendarEventIds: [] } } });
    expect(await stored()).toMatchObject({ external_copies: {} });
    expect((await stored()).finished_at).not.toBeNull();
  });
});
