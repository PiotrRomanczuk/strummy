/**
 * Who may write the notification tables, role by role, on the real database.
 * A notification goes out in the school's name, so only the service role queues
 * one (`notification_queue`) and logs its delivery (`notification_log`); the
 * service or an admin puts one in an inbox (`in_app_notifications`); only its
 * owner changes a preference row, or adds the one a newer type lacks
 * (`notification_preferences`). A teacher does not read a student's rows either.
 *
 * Complements `notification-log-queue` and `parent-notifications` in `__tests__/`
 * (another student's preferences, another family) with both teachers, an admin, a
 * visitor and the recipient's own attempts.
 *
 * Nothing here is ever sent: queue rows are due in 2099, log rows are already
 * `sent`, and every recipient is a fixture account.
 */

import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type MessageTable = 'notification_queue' | 'notification_log' | 'in_app_notifications';
type Table = MessageTable | 'notification_preferences';
type Caller = [who: string, client: () => SupabaseClient];

/** In `entity_type` of every notification of this suite, forged ones included. */
const TOKEN = `rls-notify-${rlsRunId()}-${Date.now().toString(36)}`;
const TEXT = 'RLS reminder';

/** What a notification for `to` needs in each table. */
const MESSAGE: Record<MessageTable, (to: SeededUser) => Record<string, unknown>> = {
  notification_queue: (to) => ({
    recipient_profile_id: to.id,
    template_data: {},
    scheduled_for: '2099-01-01T00:00:00Z',
  }),
  notification_log: (to) => ({
    recipient_profile_id: to.id,
    recipient_email: to.email,
    subject: TEXT,
    status: 'sent',
  }),
  in_app_notifications: (to) => ({ profile_id: to.id, title: TEXT, body: TEXT }),
};

const message = (table: MessageTable, to: SeededUser) => ({
  notification_type: 'assignment_due_reminder',
  entity_type: TOKEN,
  // New each time: a trigger drops a second pending row for one entity, without an error.
  entity_id: randomUUID(),
  ...MESSAGE[table](to),
});

/** A column a caller tries to overwrite: what the row holds and what they send. */
const PROBE: Record<Table, { column: string; held: unknown; forged: unknown }> = {
  notification_queue: { column: 'status', held: 'pending', forged: 'cancelled' },
  notification_log: { column: 'subject', held: TEXT, forged: 'overwritten' },
  in_app_notifications: { column: 'title', held: TEXT, forged: 'overwritten' },
  notification_preferences: { column: 'enabled', held: true, forged: false },
};

describeIfRls('notification tables RLS — who may write', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let visitor: SupabaseClient;

  // The recipient of every row is student A1.
  const recipient: Caller = ['the recipient', () => fx.studentA1.client];
  const teachers: Caller[] = [
    ["the recipient's teacher", () => fx.teacherA.client],
    ['another teacher', () => fx.teacherB.client],
  ];
  const others: Caller[] = [
    ...teachers,
    ['an admin', () => admin.client],
    ['a visitor who is not signed in', () => visitor],
  ];

  /**
   * The account came with one preference row per type. Removes one, so that
   * only the policy, not the unique index, can refuse a new row.
   */
  const freePreference = async (type: string) => {
    const row = { profile_id: fx.studentA1.id, notification_type: type };
    const { error } = await fx.service.from('notification_preferences').delete().match(row);
    if (error) throw new Error(`free preference ${type} failed: ${error.message}`);
    return row;
  };

  /** A new row for each test: a write that gets through fails that test, not the next ones. */
  const seed = async (table: Table) => {
    const values =
      table === 'notification_preferences'
        ? await freePreference('lesson_recap')
        : message(table, fx.studentA1);
    return seedRow(fx.service, table, values);
  };

  /**
   * Sent without `.select()`: reading the row back would apply the SELECT policy
   * too, and that one refuses even when the INSERT policy is open.
   */
  const expectInsertRefused = async (
    client: SupabaseClient,
    table: MessageTable,
    to: SeededUser
  ) => {
    const forged = message(table, to);
    const { error } = await client.from(table).insert(forged);
    expect(error?.code).toBe('42501');
    const { data } = await fx.service.from(table).select('id').eq('entity_id', forged.entity_id);
    expect(data).toEqual([]);
  };

  const expectUntouched = async (client: SupabaseClient, table: Table) => {
    const { column, held, forged } = PROBE[table];
    const id = await seed(table);
    const patch = { [column]: forged };
    const attempts = [
      await client.from(table).update(patch).eq('id', id).select('id'),
      await client.from(table).delete().eq('id', id).select('id'),
    ];
    for (const { data, error } of attempts) {
      // RLS matches no row; a role without the grant would get 42501. Both are a refusal.
      expect([undefined, '42501']).toContain(error?.code);
      expect(data ?? []).toEqual([]);
    }
    const { data } = await fx.service.from(table).select(column).eq('id', id);
    expect(data).toEqual([{ [column]: held }]);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `notify-${Date.now()}`);
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    visitor = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    // By token, so that a forged row that got in goes too. Preferences go with the account.
    for (const table of Object.keys(MESSAGE)) {
      const { error } = await fx.service.from(table).delete().eq('entity_type', TOKEN);
      if (error) failures.push(`${table}: ${error.message}`);
    }
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each(Object.keys(PROBE) as Table[])(
    '%s: the recipient reads their row, another student and both teachers do not',
    async (table) => {
      const id = await seed(table);
      const visibleTo = async (client: SupabaseClient) => {
        const { data, error } = await client.from(table).select('id').eq('id', id);
        expect(error).toBeNull();
        return data;
      };
      expect(await visibleTo(fx.studentA1.client)).toEqual([{ id }]);
      expect(await visibleTo(fx.studentB1.client)).toEqual([]);
      expect(await visibleTo(fx.teacherA.client)).toEqual([]);
      expect(await visibleTo(fx.teacherB.client)).toEqual([]);
    }
  );

  it.each([recipient, ...others])('%s cannot queue a notification', async (_who, client) => {
    await expectInsertRefused(client(), 'notification_queue', fx.studentA1);
  });

  // The recipient's own attempt is in __tests__/notification-log-queue.rls.test.ts.
  it.each(others)('%s cannot log a delivery', async (_who, client) => {
    await expectInsertRefused(client(), 'notification_log', fx.studentA1);
  });

  describe.each(['notification_queue', 'notification_log'] as const)('%s', (table) => {
    it.each([recipient, ...others])('%s cannot change or delete a row', async (_who, client) => {
      await expectUntouched(client(), table);
    });
  });

  describe('in_app_notifications', () => {
    const inbox = (client: SupabaseClient) => client.from('in_app_notifications');

    it.each([
      ['a student', () => fx.studentA1.client],
      ['a teacher', () => fx.teacherA.client],
      ['another teacher', () => fx.teacherB.client],
      ['a visitor who is not signed in', () => visitor],
    ])('%s cannot put one in any inbox', async (_who, client) => {
      // The caller's own inbox is among them.
      for (const to of [fx.studentA1, fx.studentB1, fx.teacherA, fx.teacherB]) {
        await expectInsertRefused(client(), 'in_app_notifications', to);
      }
    });

    it('an admin may put one in an inbox, and the recipient reads it', async () => {
      const sent = message('in_app_notifications', fx.studentA1);
      const { error } = await inbox(admin.client).insert(sent);
      expect(error).toBeNull();
      const { data } = await inbox(fx.studentA1.client)
        .select('title')
        .eq('entity_id', sent.entity_id);
      expect(data).toEqual([{ title: TEXT }]);
    });

    it('the recipient marks theirs as read, but cannot delete it', async () => {
      const id = await seed('in_app_notifications');
      const own = () => inbox(fx.studentA1.client);
      const read = await own().update({ is_read: true }).eq('id', id).select('is_read');
      expect(read.data).toEqual([{ is_read: true }]);
      const deleted = await own().delete().eq('id', id).select('id');
      expect(deleted.error).toBeNull();
      expect(deleted.data).toEqual([]);
      const { data } = await inbox(fx.service).select('is_read').eq('id', id);
      expect(data).toEqual([{ is_read: true }]);
    });

    it('the recipient cannot pass theirs on to another student', async () => {
      const id = await seed('in_app_notifications');
      const { error } = await inbox(fx.studentA1.client)
        .update({ profile_id: fx.studentB1.id })
        .eq('id', id);
      expect(error?.code).toBe('42501');
      const { data } = await inbox(fx.service).select('profile_id').eq('id', id);
      expect(data).toEqual([{ profile_id: fx.studentA1.id }]);
    });

    it.each(teachers)("%s cannot change or delete a student's", async (_who, client) => {
      await expectUntouched(client(), 'in_app_notifications');
    });
  });

  describe('notification_preferences', () => {
    const preferences = (client: SupabaseClient) => client.from('notification_preferences');

    it('the owner adds a missing row, for themselves only', async () => {
      const own = await freePreference('lesson_cancelled');
      const added = await preferences(fx.studentA1.client)
        .insert({ ...own, enabled: false })
        .select('enabled');
      expect(added).toMatchObject({ error: null, data: [{ enabled: false }] });

      const theirs = { profile_id: fx.studentB1.id, notification_type: 'lesson_cancelled' };
      const freed = await preferences(fx.service).delete().match(theirs);
      expect(freed.error).toBeNull();
      const forged = await preferences(fx.studentA1.client).insert(theirs);
      expect(forged.error?.code).toBe('42501');
      const { data } = await preferences(fx.service).select('id').match(theirs);
      expect(data).toEqual([]);
    });

    it('the owner cannot hand their row to another student', async () => {
      const own = await freePreference('milestone_reached');
      const id = await seedRow(fx.service, 'notification_preferences', own);
      const theirs = { profile_id: fx.studentB1.id, notification_type: 'milestone_reached' };
      await preferences(fx.service).delete().match(theirs);
      const { error } = await preferences(fx.studentA1.client)
        .update({ profile_id: fx.studentB1.id })
        .eq('id', id);
      expect(error?.code).toBe('42501');
    });

    it.each(others)('%s cannot add a row', async (_who, client) => {
      const forged = await freePreference('lesson_cancelled');
      const { error } = await preferences(client()).insert(forged);
      expect(error?.code).toBe('42501');
      const { data } = await preferences(fx.service).select('id').match(forged);
      expect(data).toEqual([]);
    });

    it('the owner switches one off, but cannot delete it', async () => {
      const id = await seed('notification_preferences');
      const own = () => preferences(fx.studentA1.client);
      const off = await own().update({ enabled: false }).eq('id', id).select('enabled');
      expect(off.data).toEqual([{ enabled: false }]);
      const deleted = await own().delete().eq('id', id).select('id');
      expect(deleted.error).toBeNull();
      expect(deleted.data).toEqual([]);
      const { data } = await preferences(fx.service).select('enabled').eq('id', id);
      expect(data).toEqual([{ enabled: false }]);
    });

    it.each(others)("%s cannot change or delete a student's", async (_who, client) => {
      await expectUntouched(client(), 'notification_preferences');
    });
  });
});
