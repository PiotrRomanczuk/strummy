/**
 * The database keeps at least one active admin (OpenProject #4086, migration
 * `20261223180000_keep_an_active_admin.sql`).
 *
 * ## What is proven where
 * The dev database is shared and has real admins, so "the last admin" cannot
 * be made there by committing anything. Two settings instead:
 *
 * 1. Dev database, one transaction per test that is ROLLED BACK: the test
 *    first demotes every other admin inside that transaction (never committed),
 *    so the test's admin A is the last one for the rest of the transaction, then
 *    tries each way of removing A. This proves the real trigger on the real
 *    schema decides correctly; it cannot show two sessions racing, because the
 *    demotions are invisible to any other session.
 * 2. A scratch database created for this suite and dropped after it: the
 *    migration file itself applied to a minimal `profiles`/`auth.users`, with
 *    exactly two admins, demoted by two sessions at the same time.
 *
 * Accounts made in the dev database are deleted by id in afterAll (also after a
 * failure); deleting a non-last admin that way is itself one of the checks.
 * Needs RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`) and the service key.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';

import { readRlsDbUrl } from '../catalog';
import {
  createRlsUser,
  createServiceClient,
  isRlsTestEnvAvailable,
  readRlsEnv,
  signInAs,
} from '..';

const url = readRlsDbUrl();
const describeWithDb = url && isRlsTestEnvAvailable() ? describe : describe.skip;

const LAST_ADMIN = 'AL409';
const MIGRATION = path.resolve(
  __dirname,
  '../../../../supabase/migrations/20261223180000_keep_an_active_admin.sql'
);

type Person = Awaited<ReturnType<typeof createRlsUser>>;

/** The SQLSTATE a statement fails with, or 'ok'. Inside a transaction: a savepoint keeps it usable. */
async function attempt(db: Client, sql: string, params: unknown[] = []): Promise<string> {
  await db.query('savepoint try_it');
  try {
    await db.query(sql, params);
    await db.query('release savepoint try_it');
    return 'ok';
  } catch (error) {
    await db.query('rollback to savepoint try_it');
    return (error as { code?: string }).code ?? 'no code';
  }
}

describeWithDb('keep an active admin — dev database, rolled-back transactions', () => {
  let db: Client;
  let service: SupabaseClient;
  const people: Person[] = [];
  let lastAdmin: Person;
  let otherAdmin: Person;
  let student: Person;

  const make = async (role: 'admin' | 'student') => {
    const person = await createRlsUser(service, role, 'last-admin', { is_development: false });
    people.push(person);
    return person;
  };

  beforeAll(async () => {
    service = createServiceClient();
    db = new Client({ connectionString: url ?? undefined, connectionTimeoutMillis: 10_000 });
    await db.connect();
    lastAdmin = await make('admin');
    otherAdmin = await make('admin');
    student = await make('student');
  }, 60_000);

  afterAll(async () => {
    await db?.query('rollback').catch(() => undefined);
    await db?.end().catch(() => undefined);
    if (!service) return;
    const failed: string[] = [];
    // auth.admin.deleteUser of a non-last admin must still work; the profile cascades.
    for (const person of people) {
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failed.push(`account ${person.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('lets one admin of several be demoted and promoted again (committed)', async () => {
    const demote = await service
      .from('profiles')
      .update({ is_admin: false })
      .eq('id', otherAdmin.id);
    expect(demote.error).toBeNull();
    const promote = await service
      .from('profiles')
      .update({ is_admin: true })
      .eq('id', otherAdmin.id);
    expect(promote.error).toBeNull();
  });

  describe('A is the only active admin inside the transaction', () => {
    const a = () => [lastAdmin.id];

    beforeEach(async () => {
      await db.query('begin');
      // Allowed one row at a time: A stays an active admin throughout.
      await db.query(
        'update public.profiles set is_admin = false where is_admin and id <> $1',
        a()
      );
    });

    afterEach(() => db.query('rollback'));

    it.each([
      ['removing the admin role', 'update public.profiles set is_admin = false where id = $1'],
      ['deactivating', 'update public.profiles set is_active = false where id = $1'],
      ['soft-deleting', 'update public.profiles set deleted_at = now() where id = $1'],
      [
        'unlinking the sign-in account',
        'update public.profiles set user_id = null, is_shadow = true where id = $1',
      ],
      [
        'setting every role to false',
        'update public.profiles set is_admin = false, is_teacher = false, is_student = false, is_parent = false where id = $1',
      ],
      ['deleting the profile', 'delete from public.profiles where id = $1'],
      [
        'removing every admin in one statement',
        'update public.profiles set is_admin = false where is_admin and $1::uuid is not null',
      ],
    ])('refuses %s', async (_label, sql) => {
      expect(await attempt(db, sql, a())).toBe(LAST_ADMIN);
    });

    it.each([
      ['deleting the account (auth.admin.deleteUser)', 'delete from auth.users where id = $1'],
      [
        'banning the account',
        "update auth.users set banned_until = now() + interval '1 day' where id = $1",
      ],
      ['soft-deleting the account', 'update auth.users set deleted_at = now() where id = $1'],
    ])('refuses %s', async (_label, sql) => {
      expect(await attempt(db, sql, [lastAdmin.userId])).toBe(LAST_ADMIN);
    });

    it('still allows ordinary edits of the last admin and changes to other people', async () => {
      expect(
        await attempt(db, "update public.profiles set full_name = 'Renamed' where id = $1", a())
      ).toBe('ok');
      expect(
        await attempt(db, 'update public.profiles set is_active = false where id = $1', [
          student.id,
        ])
      ).toBe('ok');
      expect(await attempt(db, 'delete from auth.users where id = $1', [student.userId])).toBe(
        'ok'
      );
    });

    it('lets the last admin step down once someone else is an admin', async () => {
      expect(
        await attempt(db, 'update public.profiles set is_admin = true where id = $1', [
          otherAdmin.id,
        ])
      ).toBe('ok');
      expect(
        await attempt(db, 'update public.profiles set is_admin = false where id = $1', a())
      ).toBe('ok');
    });
  });
});

describeWithDb('is_last_active_admin — the early answer the app asks for', () => {
  let db: Client;
  let service: SupabaseClient;
  const people: Person[] = [];
  let lastAdmin: Person;
  let otherAdmin: Person;
  let student: Person;

  const make = async (role: 'admin' | 'student') => {
    const person = await createRlsUser(service, role, 'is-last-admin', { is_development: false });
    people.push(person);
    return person;
  };
  /** The function's answer inside the open transaction, asked as `claims`. */
  const ask = async (profileId: string, claims: Record<string, string>) => {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    const { rows } = await db.query<{ last: boolean }>(
      'select public.is_last_active_admin($1) as last',
      [profileId]
    );
    return rows[0].last;
  };
  const asService = { role: 'service_role' };

  beforeAll(async () => {
    service = createServiceClient();
    db = new Client({ connectionString: url ?? undefined, connectionTimeoutMillis: 10_000 });
    await db.connect();
    lastAdmin = await make('admin');
    otherAdmin = await make('admin');
    student = await make('student');
  }, 60_000);

  afterAll(async () => {
    await db?.query('rollback').catch(() => undefined);
    await db?.end().catch(() => undefined);
    if (!service) return;
    const failed: string[] = [];
    for (const person of people) {
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failed.push(`account ${person.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  describe('inside a rolled-back transaction where A is the only active admin', () => {
    beforeEach(async () => {
      await db.query('begin');
      await db.query('update public.profiles set is_admin = false where is_admin and id <> $1', [
        lastAdmin.id,
      ]);
    });

    afterEach(() => db.query('rollback'));

    it('is true for A and false for anyone who is not an active admin', async () => {
      expect(await ask(lastAdmin.id, asService)).toBe(true);
      expect(await ask(otherAdmin.id, asService)).toBe(false);
      expect(await ask(student.id, asService)).toBe(false);
    });

    it('is false for A once another active admin exists', async () => {
      await db.query('update public.profiles set is_admin = true where id = $1', [otherAdmin.id]);
      expect(await ask(lastAdmin.id, asService)).toBe(false);
    });

    it.each([
      ['banned', "update auth.users set banned_until = now() + interval '1 day' where id = $1"],
      ['soft-deleted', 'update auth.users set deleted_at = now() where id = $1'],
    ])('is true for A when the other admin’s account is %s', async (_label, sql) => {
      await db.query('update public.profiles set is_admin = true where id = $1', [otherAdmin.id]);
      await db.query(sql, [otherAdmin.userId]);
      expect(await ask(lastAdmin.id, asService)).toBe(true);
    });

    it('answers a signed-in admin', async () => {
      expect(await ask(lastAdmin.id, { role: 'authenticated', sub: lastAdmin.userId })).toBe(true);
    });
  });

  it('is refused to anonymous callers and to a signed-in non-admin', async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    const anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const asStudent = await signInAs(student.email, student.password);
    for (const client of [anon, asStudent]) {
      const { data, error } = await client.rpc('is_last_active_admin', {
        p_profile_id: lastAdmin.id,
      });
      expect(data).toBeNull();
      expect(error?.code).toBe('42501');
    }
  });

  it('answers an admin session and the service role through the API', async () => {
    const asAdmin = await signInAs(lastAdmin.email, lastAdmin.password);
    for (const client of [asAdmin, service]) {
      // The dev database has other admins, so nobody here is the last one.
      const { data, error } = await client.rpc('is_last_active_admin', {
        p_profile_id: lastAdmin.id,
      });
      expect(error).toBeNull();
      expect(data).toBe(false);
    }
  });
});

describeWithDb('keep an active admin — two sessions at once, scratch database', () => {
  const name = `rls_last_admin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const A = '00000000-0000-4000-8000-00000000000a';
  const B = '00000000-0000-4000-8000-00000000000b';
  let root: Client;
  let one: Client;
  let two: Client;
  let scratchUrl: string;

  const connect = async () => {
    const client = new Client({ connectionString: scratchUrl, connectionTimeoutMillis: 10_000 });
    await client.connect();
    return client;
  };
  const admins = async () =>
    (
      await one.query<{ id: string }>('select id from public.profiles where is_admin order by id')
    ).rows.map((r) => r.id);
  const codeOf = (promise: Promise<unknown>) =>
    promise.then(
      () => 'ok',
      (error: { code?: string }) => error.code ?? 'no code'
    );

  beforeAll(async () => {
    root = new Client({ connectionString: url ?? undefined, connectionTimeoutMillis: 10_000 });
    await root.connect();
    await root.query(`create database ${name}`);
    const parsed = new URL(url ?? '');
    parsed.pathname = `/${name}`;
    scratchUrl = parsed.toString();
    one = await connect();
    two = await connect();
    // Only the columns the migration reads.
    await one.query(`
      create schema auth;
      create table auth.users (id uuid primary key, banned_until timestamptz, deleted_at timestamptz);
      create table public.profiles (
        id uuid primary key, user_id uuid references auth.users (id) on delete cascade,
        is_admin boolean not null default false, is_active boolean not null default true,
        deleted_at timestamptz);`);
    await one.query(readFileSync(MIGRATION, 'utf8'));
    await one.query('insert into auth.users (id) values ($1), ($2)', [A, B]);
    await one.query(
      'insert into public.profiles (id, user_id, is_admin) values ($1, $1, true), ($2, $2, true)',
      [A, B]
    );
  }, 60_000);

  beforeEach(() => one.query('update public.profiles set is_admin = true'));

  afterAll(async () => {
    await one?.end().catch(() => undefined);
    await two?.end().catch(() => undefined);
    await root?.query(`drop database if exists ${name} with (force)`);
    await root?.end();
  }, 60_000);

  it('read committed: the second of two admins demoting each other is refused', async () => {
    await one.query('begin');
    await two.query('begin');
    await one.query('update public.profiles set is_admin = false where id = $1', [A]);
    // Waits on the advisory lock the first session holds.
    let settled = false;
    const second = codeOf(
      two.query('update public.profiles set is_admin = false where id = $1', [B])
    ).finally(() => (settled = true));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(settled).toBe(false);
    await one.query('commit');
    expect(await second).toBe(LAST_ADMIN);
    await two.query('rollback');
    expect(await admins()).toEqual([B]);
  });

  it('repeatable read: a snapshot older than the other demotion does not count it', async () => {
    await two.query('begin isolation level repeatable read');
    await two.query('select 1 from public.profiles'); // the snapshot is taken here
    await one.query('update public.profiles set is_admin = false where id = $1', [A]);
    const code = await codeOf(
      two.query('update public.profiles set is_admin = false where id = $1', [B])
    );
    await two.query('rollback');
    expect(['40001', LAST_ADMIN]).toContain(code);
    expect(await admins()).toEqual([B]);
  });

  it('a database with no admin keeps working, and its first admin can be added', async () => {
    await one.query('begin');
    // Triggers off only to reach the empty state; everything after runs with them.
    await one.query('set local session_replication_role = replica');
    await one.query('delete from public.profiles');
    await one.query('set local session_replication_role = origin');
    const steps = [
      "insert into public.profiles (id, user_id) values ('" + A + "', '" + A + "')",
      'update public.profiles set is_active = false',
      'update public.profiles set is_active = true',
      "update auth.users set banned_until = now() + interval '1 day'",
      'update auth.users set banned_until = null',
      'update public.profiles set is_admin = true',
    ];
    for (const sql of steps) expect(await attempt(one, sql)).toBe('ok');
    expect(await admins()).toEqual([A]);
    await one.query('rollback');
  });
});
