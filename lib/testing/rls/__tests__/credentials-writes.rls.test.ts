/**
 * Credentials belong to the account they were issued to: Google OAuth tokens
 * (`user_integrations`), calendar push channels (`webhook_subscriptions`) and
 * API keys (`api_keys`). Nobody else reads, plants, overwrites or deletes them.
 * `calendar-integrations` and `other-tables` pin the owner's own inserts and
 * some of another user's attempts; this suite takes every command as every role.
 *
 * Identity space: `user_id` is the AUTH uid on all three tables, so the suite
 * uses `.userId`, never `.id`.
 *
 * A refused UPDATE or DELETE is not an error under RLS, it matches no rows, so
 * every refusal ends by reading the owner's rows back with the service client.
 * Each test gets a fresh row: a refusal that stops working fails its own case,
 * not the ones after it.
 */

import { randomBytes } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

const TABLES = ['user_integrations', 'webhook_subscriptions', 'api_keys'] as const;
type Table = (typeof TABLES)[number];
type Row = Record<string, unknown>;

/** Part of every row of this run; the values around it are visibly fake. */
const TOKEN = randomBytes(8).toString('hex');
const IN_A_MONTH = Date.now() + 30 * 24 * 60 * 60 * 1000;

const rowFor = (table: Table, userId: string, label: string): Row => {
  const mark = `rls-${label}-${TOKEN}`;
  if (table === 'api_keys') return { user_id: userId, name: mark, key_hash: mark };
  const base = { user_id: userId, provider: mark };
  if (table === 'webhook_subscriptions') {
    return { ...base, channel_id: mark, resource_id: mark, expiration: IN_A_MONTH };
  }
  return { ...base, access_token: mark, refresh_token: mark, expires_at: IN_A_MONTH };
};

/** What a takeover would write: other tokens, a dead channel, another key. */
const CHANGES: Record<Table, Row> = {
  user_integrations: { access_token: 'changed', refresh_token: 'changed', expires_at: 0 },
  webhook_subscriptions: { resource_id: 'changed', expiration: 0 },
  api_keys: { key_hash: `changed-${TOKEN}`, is_active: false },
};

/** No row came back. An error is fine only as "permission denied", not as a broken query. */
function expectNoRows(result: { data: unknown[] | null; error: { code: string } | null }) {
  if (result.error) expect(result.error.code).toBe('42501');
  expect(result.data ?? []).toEqual([]);
}

describeIfRls('OAuth tokens, webhook channels and API keys belong to their owner', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let anon: SupabaseClient;

  const OTHERS: [string, () => SupabaseClient][] = [
    ['another teacher', () => fx.teacherB.client],
    ["the owner's student", () => fx.studentA1.client],
    ['an admin', () => admin.client],
    ['an anonymous caller', () => anon],
  ];

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `credentials-${TOKEN}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  describe.each(TABLES)('%s', (table) => {
    /** Teacher A's row, as stored: the credential everybody else is after. */
    let seeded: Row;

    beforeEach(async () => {
      const { data, error } = await fx.service
        .from(table)
        .insert(rowFor(table, fx.teacherA.userId, 'owner'))
        .select('*')
        .single();
      if (error) throw new Error(`seed ${table} failed: ${error.message}`);
      seeded = data;
    });

    // Every row made here, a forged one included, names teacher A or B as its owner.
    afterEach(async () => {
      if (!fx) return;
      const owners = [fx.teacherA.userId, fx.teacherB.userId];
      const { error } = await fx.service.from(table).delete().in('user_id', owners);
      if (error) throw new Error(`cleanup ${table} failed: ${error.message}`);
    });

    /** The owner's rows are exactly the seeded one, unchanged. */
    const expectUntouched = async () => {
      const { data, error } = await fx.service
        .from(table)
        .select('*')
        .eq('user_id', fx.teacherA.userId);
      expect(error).toBeNull();
      expect(data).toEqual([seeded]);
    };

    it.each(OTHERS)("%s does not read the owner's row", async (_who, client) => {
      expectNoRows(await client().from(table).select('user_id').eq('user_id', fx.teacherA.userId));
      await expectUntouched();
    });

    // Sent without .select(): reading the new row back is refused by the SELECT
    // policy with the same code, so a too wide INSERT policy would go unnoticed.
    it.each(OTHERS)("%s cannot insert a row in the owner's name", async (_who, client) => {
      const { error } = await client()
        .from(table)
        .insert(rowFor(table, fx.teacherA.userId, 'forged'));
      expect(error?.code).toBe('42501');
      await expectUntouched();
    });

    it.each(OTHERS)("%s cannot change the owner's row", async (_who, client) => {
      expectNoRows(
        await client()
          .from(table)
          .update(CHANGES[table])
          .eq('user_id', fx.teacherA.userId)
          .select('user_id')
      );
      await expectUntouched();
    });

    it.each(OTHERS)("%s cannot delete the owner's row", async (_who, client) => {
      expectNoRows(
        await client().from(table).delete().eq('user_id', fx.teacherA.userId).select('user_id')
      );
      await expectUntouched();
    });

    it("another teacher cannot move a row of their own to the owner's account", async () => {
      const own = await fx.service.from(table).insert(rowFor(table, fx.teacherB.userId, 'moved'));
      expect(own.error).toBeNull();
      const { error } = await fx.teacherB.client
        .from(table)
        .update({ user_id: fx.teacherA.userId })
        .eq('user_id', fx.teacherB.userId);
      expect(error?.code).toBe('42501');
      await expectUntouched();
    });

    // The same requests as above, so the refusals are about the caller, not the request.
    it('the owner changes and deletes their own row', async () => {
      const { client, userId } = fx.teacherA;
      const changed = await client
        .from(table)
        .update(CHANGES[table])
        .eq('user_id', userId)
        .select('*');
      expect(changed.error).toBeNull();
      expect(changed.data).toEqual([
        { ...seeded, ...CHANGES[table], updated_at: expect.any(String) },
      ]);
      const deleted = await client.from(table).delete().eq('user_id', userId).select('user_id');
      expect(deleted.error).toBeNull();
      expect(deleted.data).toEqual([{ user_id: userId }]);
    });
  });
});
