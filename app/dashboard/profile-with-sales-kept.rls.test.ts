/**
 * A profile with sales is kept (owner's decision 2026-12-24, migration
 * 20261224150000): deleting a student used to take the sales, the payments
 * and the credit ledger along (foreign keys ON DELETE CASCADE).
 *
 * What is pinned here, on the real database under real sessions:
 *  - "Delete profile" answers has_sales for the student's teacher and for an
 *    admin, and the sale, its credits and the billing customer stay;
 *  - a withdrawn sale keeps the student too;
 *  - an admin's plain DELETE is refused for the student, the payer and the
 *    teacher of a sale (SA409);
 *  - teacher B gets "not found" (the RPC: "not yours"), a student and an
 *    anonymous caller "unauthorized": none of them learns about the sale;
 *  - a shadow student without sales is still deleted;
 *  - the service role (maintenance, test cleanup) may still delete.
 *
 * @see supabase/migrations/20261224150000_profile_with_sales_kept.sql
 * @see app/dashboard/actions.ts deleteShadowUser
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { PG_PROFILE_HAS_SALES } from '@/lib/api/pg-error-codes';
import { SHADOW_NOT_YOURS, shadowRpcMessage } from '@/lib/auth/shadow-rpc-errors';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { deleteShadowUser } from './actions';

describeIfRls('a profile with sales cannot be deleted; its payment history stays', () => {
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let packageId = '';
  const profileIds: string[] = [];
  const saleIds: string[] = [];
  /** A shadow student of teacher A with one paid sale, its credits and a billing customer. */
  const sold = { student: '', payer: '', sale: '', credit: '' };

  const shadow = async (label: string) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS sales kept ${label} ${token}`,
      is_shadow: true,
      is_student: true,
      is_development: false,
    });
    profileIds.push(id);
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherA.id,
      student_id: id,
    });
    return id;
  };
  const sell = async (studentId: string, extra: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: studentId,
      payer_id: studentId,
      package_id: packageId,
      description: `RLS sale ${token}`,
      lesson_count: 4,
      amount_cents: 48000,
      ...extra,
    });
    saleIds.push(id);
    return id;
  };
  const count = async (table: string, column: string, id: string) => {
    const { data, error } = await fx.service.from(table).select(column).eq(column, id);
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []).length;
  };
  const expectHistoryKept = async () => {
    expect(await count('profiles', 'id', sold.student)).toBe(1);
    expect(await count('package_purchases', 'id', sold.sale)).toBe(1);
    expect(await count('lesson_credit_entries', 'id', sold.credit)).toBe(1);
    expect(await count('billing_customers', 'profile_id', sold.student)).toBe(1);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the action gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `sales-kept-${token}`, {
      is_development: false,
    });
    packageId = await seedRow(fx.service, 'lesson_packages', {
      teacher_id: fx.teacherA.id,
      name: `RLS package ${token}`,
      lesson_count: 4,
      price_cents: 48000,
    });
    sold.student = await shadow('sold');
    sold.payer = await shadow('payer');
    sold.sale = await sell(sold.student, {
      payer_id: sold.payer,
      status: 'paid',
      paid_at: new Date().toISOString(),
    });
    sold.credit = await seedRow(fx.service, 'lesson_credit_entries', {
      teacher_id: fx.teacherA.id,
      student_id: sold.student,
      purchase_id: sold.sale,
      delta: 4,
      reason: 'purchase',
    });
    const customer = await fx.service
      .from('billing_customers')
      .insert({ profile_id: sold.student, infakt_client_id: `rls-kept-${sold.student}` });
    if (customer.error) throw new Error(`seed billing_customers: ${customer.error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    const remove = async (table: string, column: string, ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await fx.service.from(table).delete().in(column, ids);
      if (error) failed.push(`${table}: ${error.message}`);
    };
    await remove('lesson_credit_entries', 'student_id', profileIds);
    await remove('package_purchases', 'id', saleIds);
    await remove('billing_customers', 'profile_id', profileIds);
    await remove('teacher_student_links', 'student_id', profileIds);
    await remove('profiles', 'id', profileIds);
    if (packageId) await remove('lesson_packages', 'id', [packageId]);
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failed.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('the teacher gets has_sales; the sale, its credits and the customer stay', async () => {
    await actAs(fx.teacherA);
    await expect(deleteShadowUser(sold.student)).resolves.toEqual({ error: 'has_sales' });
    await expectHistoryKept();
  });

  it('an admin gets the same answer, through the action and a plain DELETE', async () => {
    await actAs(admin);
    await expect(deleteShadowUser(sold.student)).resolves.toEqual({ error: 'has_sales' });
    const client = await signInAs(admin.email, admin.password);
    const { error } = await client.from('profiles').delete().eq('id', sold.student);
    expect(error?.code).toBe(PG_PROFILE_HAS_SALES);
    await expectHistoryKept();
  });

  it('the payer and the teacher of a sale are kept too', async () => {
    const client = await signInAs(admin.email, admin.password);
    for (const id of [sold.payer, fx.teacherA.id]) {
      const { error } = await client.from('profiles').delete().eq('id', id);
      expect(error?.code).toBe(PG_PROFILE_HAS_SALES);
      expect(await count('profiles', 'id', id)).toBe(1);
    }
    await expectHistoryKept();
  });

  it('a withdrawn sale keeps the student too', async () => {
    const id = await shadow('withdrawn');
    const sale = await sell(id, { status: 'cancelled' });
    await actAs(fx.teacherA);
    await expect(deleteShadowUser(id)).resolves.toEqual({ error: 'has_sales' });
    expect(await count('package_purchases', 'id', sale)).toBe(1);
  });

  it('nobody else learns about the sale: teacher B, a student, an anonymous caller', async () => {
    await actAs(fx.teacherB);
    await expect(deleteShadowUser(sold.student)).rejects.toThrow('Profile not found');
    const direct = await fx.teacherB.client.rpc('teacher_delete_shadow_student', {
      p_student_id: sold.student,
    });
    expect(shadowRpcMessage(direct.error, 'fallback')).toBe(SHADOW_NOT_YOURS);
    await actAs(fx.studentA1);
    await expect(deleteShadowUser(sold.student)).rejects.toThrow(/Unauthorized/);
    actAsAnonymous();
    await expect(deleteShadowUser(sold.student)).rejects.toThrow(/Unauthorized/);

    for (const client of [fx.teacherA.client, fx.teacherB.client, fx.studentA1.client]) {
      const { data } = await client.from('profiles').delete().eq('id', sold.student).select('id');
      expect(data ?? []).toEqual([]);
    }
    await expectHistoryKept();
  });

  it('a shadow student without sales is still deleted', async () => {
    const id = await shadow('no-sales');
    await actAs(fx.teacherA);
    await expect(deleteShadowUser(id)).resolves.toBeUndefined();
    expect(await count('profiles', 'id', id)).toBe(0);
  });

  it('the service role may still delete one, its sale included', async () => {
    const id = await shadow('service');
    const sale = await sell(id);
    const { error } = await fx.service.from('profiles').delete().eq('id', id);
    expect(error).toBeNull();
    expect(await count('profiles', 'id', id)).toBe(0);
    expect(await count('package_purchases', 'id', sale)).toBe(0);
  });
});
