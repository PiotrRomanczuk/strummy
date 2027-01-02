/**
 * Who may read and who may change billing data, role by role, on the real dev
 * stack. Complements `billing.rls.test.ts` (own side vs. the other teacher's
 * side, student write attempts) with the cases it leaves out: a visitor who
 * is not signed in, a parent of ANOTHER child, the payer, and the admin — and
 * with direct UPDATE / DELETE attempts on every billing table from every
 * role. The tables grant `select` only, so every write must leave the rows
 * exactly as they were.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

const TABLES = [
  'lesson_packages',
  'package_purchases',
  'lesson_credit_entries',
  'billing_settings',
  'billing_customers',
] as const;

describeIfRls('billing access matrix', () => {
  let fx: TwoTeacherFixture;
  let parentA: SeededUser;
  let parentB: SeededUser;
  let admin: SeededUser;
  let anon: SupabaseClient;
  let packageA: string;
  let purchaseA: string;
  let purchaseB: string;
  let purchaseByPayer: string;

  const rowsOf = async (client: SupabaseClient, table: (typeof TABLES)[number]) => {
    const { data } = await client.from(table).select('*');
    return data ?? [];
  };

  const insertOne = async (table: string, values: Record<string, unknown>) => {
    const { data, error } = await fx.service.from(table).insert(values).select('id').single();
    if (error || !data) throw new Error(`seed ${table} failed: ${error?.message}`);
    return data.id as string;
  };

  /** The rows the writes below aim at. Only these: other suites change theirs meanwhile. */
  const snapshot = async () => {
    const result: Record<string, unknown> = {};
    for (const table of TABLES) {
      const all = fx.service.from(table).select('*').order('created_at');
      const { data, error } = await (table === 'billing_customers'
        ? all.eq('profile_id', fx.studentA1.id)
        : all.eq('teacher_id', fx.teacherA.id));
      if (error || data.length === 0) throw new Error(`${table}: ${error?.message ?? 'no row'}`);
      result[table] = data;
    }
    return JSON.stringify(result);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    parentA = await createSignedInRlsUser(fx.service, 'student', 'matrix-parent-a');
    parentB = await createSignedInRlsUser(fx.service, 'student', 'matrix-parent-b');
    admin = await createSignedInRlsUser(fx.service, 'admin', 'matrix-admin');
    for (const [child, parent] of [
      [fx.studentA1, parentA],
      [fx.studentB1, parentB],
    ] as const) {
      const { error } = await fx.service
        .from('profiles')
        .update({ parent_id: parent.id })
        .eq('id', child.id);
      if (error) throw new Error(`link parent failed: ${error.message}`);
    }

    packageA = await insertOne('lesson_packages', {
      teacher_id: fx.teacherA.id,
      name: 'Matrix A',
      lesson_count: 4,
      price_cents: 48000,
    });
    const sale = (teacher: string, student: string, extra: Record<string, unknown> = {}) =>
      insertOne('package_purchases', {
        teacher_id: teacher,
        student_id: student,
        payer_id: student,
        description: 'Matrix karnet',
        lesson_count: 4,
        amount_cents: 48000,
        ...extra,
      });
    purchaseA = await sale(fx.teacherA.id, fx.studentA1.id);
    purchaseB = await sale(fx.teacherB.id, fx.studentB1.id);
    // A sale for A1 that a different person (parent B) pays for.
    purchaseByPayer = await sale(fx.teacherA.id, fx.studentA1.id, { payer_id: parentB.id });

    const seeded = await Promise.all([
      fx.service.from('lesson_credit_entries').insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        delta: 4,
        reason: 'purchase',
        purchase_id: purchaseA,
      }),
      fx.service.from('billing_settings').insert({ teacher_id: fx.teacherA.id }),
      fx.service
        .from('billing_customers')
        .insert({ profile_id: fx.studentA1.id, infakt_client_id: `matrix-${fx.studentA1.id}` }),
    ]);
    const failed = seeded.find((result) => result.error);
    if (failed?.error) throw new Error(`seed failed: ${failed.error.message}`);
  }, 60_000);

  afterAll(async () => {
    // Unlink the parents first so deleting them does not trip on the children.
    await fx?.service
      .from('profiles')
      .update({ parent_id: null })
      .in('id', [fx.studentA1.id, fx.studentB1.id]);
    for (const user of [parentA, parentB, admin]) {
      if (user) await fx?.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  it.each(TABLES)('a visitor who is not signed in reads nothing of %s', async (table) => {
    const { data, error } = await anon.from(table).select('*');
    // Either a permission error or an empty list: never a row.
    expect(data ?? []).toEqual([]);
    if (error) expect(error.code).toMatch(/42501|PGRST/);
  });

  it("a parent reads only their own child's billing, not another child's", async () => {
    const purchases = (await rowsOf(parentA.client, 'package_purchases')).map((row) => row.id);
    expect(purchases).toContain(purchaseA);
    expect(purchases).not.toContain(purchaseB);
    expect(await rowsOf(parentA.client, 'lesson_credit_entries')).toHaveLength(1);

    // Parent B has the other child: sees the other teacher's sale, none of A1's ledger.
    expect((await rowsOf(parentB.client, 'package_purchases')).map((row) => row.id)).toContain(
      purchaseB
    );
    expect(await rowsOf(parentB.client, 'lesson_credit_entries')).toEqual([]);
    expect(await rowsOf(parentB.client, 'billing_customers')).toEqual([]);
  });

  it('the payer of a sale sees that sale, but not the ledger of the student it credits', async () => {
    const purchases = (await rowsOf(parentB.client, 'package_purchases')).map((row) => row.id);
    expect(purchases).toContain(purchaseByPayer);
    expect(await rowsOf(parentB.client, 'lesson_credit_entries')).toEqual([]);
  });

  it('a parent does not see the price list of a teacher their child never had a lesson with', async () => {
    expect(await rowsOf(parentB.client, 'lesson_packages')).toEqual([]);
    expect((await rowsOf(parentA.client, 'lesson_packages')).map((row) => row.id)).toEqual([
      packageA,
    ]);
  });

  it('an admin reads every teacher’s billing', async () => {
    const purchases = (await rowsOf(admin.client, 'package_purchases')).map((row) => row.id);
    expect(purchases).toEqual(expect.arrayContaining([purchaseA, purchaseB, purchaseByPayer]));
    expect(await rowsOf(admin.client, 'billing_settings')).not.toHaveLength(0);
  });

  describe('direct writes change nothing, whoever sends them', () => {
    const writers: Array<[string, () => SupabaseClient]> = [
      ['the owning teacher', () => fx.teacherA.client],
      ['another teacher', () => fx.teacherB.client],
      ['the student', () => fx.studentA1.client],
      ['the parent', () => parentA.client],
      ['the payer', () => parentB.client],
      ['an admin', () => admin.client],
      ['a visitor who is not signed in', () => anon],
    ];

    it.each(writers)(
      '%s: update and delete leave every billing row as it was',
      async (_who, client) => {
        const before = await snapshot();
        const c = client();
        const now = new Date().toISOString();

        await c.from('package_purchases').update({ amount_cents: 1 }).eq('id', purchaseA);
        await c
          .from('package_purchases')
          .update({ status: 'paid', paid_at: now })
          .eq('id', purchaseA);
        await c.from('lesson_packages').update({ price_cents: 1 }).eq('id', packageA);
        await c
          .from('lesson_credit_entries')
          .update({ delta: 100 })
          .eq('student_id', fx.studentA1.id);
        await c
          .from('billing_settings')
          .update({ payment_term_days: 0 })
          .eq('teacher_id', fx.teacherA.id);
        await c
          .from('billing_customers')
          .update({ infakt_client_id: 'taken' })
          .eq('profile_id', fx.studentA1.id);

        await c.from('package_purchases').delete().eq('id', purchaseA);
        await c.from('lesson_packages').delete().eq('id', packageA);
        await c.from('lesson_credit_entries').delete().eq('student_id', fx.studentA1.id);
        await c.from('billing_settings').delete().eq('teacher_id', fx.teacherA.id);
        await c.from('billing_customers').delete().eq('profile_id', fx.studentA1.id);

        expect(await snapshot()).toBe(before);
      }
    );

    it.each(writers)('%s: inserting into any billing table is refused', async (_who, client) => {
      const c = client();
      const attempts = await Promise.all([
        c.from('lesson_packages').insert({
          teacher_id: fx.teacherA.id,
          name: 'matrix-insert',
          lesson_count: 1,
          price_cents: 1,
        }),
        c.from('package_purchases').insert({
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          description: 'matrix-insert',
          lesson_count: 1,
          amount_cents: 0,
        }),
        c.from('lesson_credit_entries').insert({
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          delta: 50,
          reason: 'manual',
        }),
        c.from('billing_settings').insert({ teacher_id: fx.studentB1.id }),
        c.from('billing_customers').insert({
          profile_id: fx.studentB1.id,
          infakt_client_id: `matrix-insert-${fx.studentB1.id}`,
        }),
      ]);
      for (const attempt of attempts) expect(attempt.error).not.toBeNull();

      const { data: leaked } = await fx.service
        .from('lesson_packages')
        .select('id')
        .eq('name', 'matrix-insert');
      expect(leaked).toEqual([]);
    });
  });
});
