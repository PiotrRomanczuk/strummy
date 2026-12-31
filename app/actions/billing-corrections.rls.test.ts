/**
 * Taking back a payment, refunding a package and correcting a balance by hand:
 * the real server actions under real sessions, on the real dev stack.
 *
 * @see app/actions/billing-corrections.ts
 */
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { settlePurchase } from '@/lib/services/billing/invoice-settle';
import { getStudentBilling } from '@/lib/services/billing/student-billing-queries';
import {
  correctLessonBalance,
  refundPackagePurchase,
  undoPackagePayment,
} from './billing-corrections';
import { markPackagePurchasePaid } from './billing-purchases';

type Login = { email: string; password: string; id: string; userId: string };

describeIfRls('billing corrections on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: Login;
  /** A teacher with no admin flag: every billing action refuses them. */
  let plainTeacher: Login;

  const saleRow = async (id: string) => {
    const { data } = await fx.service.from('package_purchases').select('*').eq('id', id).single();
    return data as Record<string, unknown>;
  };
  const balance = async () => {
    const { data } = await fx.service
      .from('lesson_credit_entries')
      .select('delta')
      .eq('student_id', fx.studentA1.id)
      .eq('teacher_id', fx.teacherA.id);
    return (data ?? []).reduce((sum, row) => sum + row.delta, 0);
  };
  const entry = (delta: number) =>
    seedRow(fx.service, 'lesson_credit_entries', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      delta,
      reason: 'manual',
      note: 'RLS',
    });
  const paidSale = async (values: Record<string, unknown> = {}) => {
    const purchaseId = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48001,
      ...values,
    });
    await actAs(fx.teacherA);
    await markPackagePurchasePaid({ purchaseId, method: 'transfer' });
    return purchaseId;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB]) {
      // Only an admin runs billing; the actions stay pinned to their own rows.
      await updateRow(fx.service, 'profiles', user.id, { is_development: false, is_admin: true });
    }
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
    demoTeacher = await createRlsUser(
      fx.service,
      'teacher',
      `billing-corr-${Date.now().toString(36)}`
    );
    plainTeacher = await createRlsUser(
      fx.service,
      'teacher',
      `billing-plain-${Date.now().toString(36)}`,
      {
        is_development: false,
      }
    );
  }, 60_000);

  beforeEach(async () => {
    await fx.service.from('lesson_credit_entries').delete().eq('student_id', fx.studentA1.id);
    await fx.service.from('package_purchases').delete().eq('student_id', fx.studentA1.id);
  });

  afterAll(async () => {
    for (const user of [demoTeacher, plainTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  describe('undoPackagePayment', () => {
    it('puts the sale back to unpaid, takes its credit away, and it can be paid again', async () => {
      const purchaseId = await paidSale();
      expect(await balance()).toBe(4);
      await expect(undoPackagePayment({ purchaseId })).resolves.toEqual({ ok: true });
      expect(await saleRow(purchaseId)).toMatchObject({
        status: 'pending',
        paid_at: null,
        payment_method: null,
      });
      expect(await balance()).toBe(0);

      await markPackagePurchasePaid({ purchaseId, method: 'cash' });
      expect(await balance()).toBe(4);
    });

    it('is refused once inFakt knows about the payment', async () => {
      const purchaseId = await paidSale({ infakt_invoice_id: `rls-${Date.now()}` });
      await expect(undoPackagePayment({ purchaseId })).resolves.toEqual({
        error: 'The invoice is already paid in inFakt',
      });
      expect(await saleRow(purchaseId)).toMatchObject({ status: 'paid' });
      expect(await balance()).toBe(4);
    });
  });

  describe('refundPackagePurchase', () => {
    it('takes back only the lessons not held, with their share of the price', async () => {
      const purchaseId = await paidSale();
      await entry(-1);
      await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({ ok: true });
      expect(await saleRow(purchaseId)).toMatchObject({
        status: 'refunded',
        refunded_cents: 36001,
      });
      expect(await balance()).toBe(0);
      await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({
        error: 'Purchase is not paid',
      });
    });

    it('gives back what is left of that package, not of a newer one at another price', async () => {
      const older = await paidSale({ lesson_count: 1, amount_cents: 15000, description: 'RLS 1' });
      const newer = await paidSale({ lesson_count: 10, amount_cents: 100000 });
      await entry(-3);
      const left = async () => {
        const { purchases } = await getStudentBilling(fx.studentA1.id, fx.teacherA.id);
        return new Map(purchases.map((sale) => [sale.id, sale.lessonsLeft]));
      };
      expect(await left()).toEqual(
        new Map([
          [older, 0],
          [newer, 8],
        ])
      );
      await expect(refundPackagePurchase({ purchaseId: older })).resolves.toEqual({
        error: 'Every lesson of this package was held',
      });
      expect(await saleRow(older)).toMatchObject({ status: 'paid', refunded_cents: null });
      expect(await balance()).toBe(8);

      await expect(refundPackagePurchase({ purchaseId: newer })).resolves.toEqual({ ok: true });
      expect(await saleRow(newer)).toMatchObject({ status: 'refunded', refunded_cents: 80000 });
      expect(await balance()).toBe(0);
    });

    it('never gives the same lessons back twice when two refunds race', async () => {
      const sales = [await paidSale(), await paidSale()];
      await entry(-5);
      const results = await Promise.all(
        sales.map((purchaseId) => refundPackagePurchase({ purchaseId }))
      );
      // Five lessons used up the first package and one lesson of the second.
      expect(results).toEqual([{ error: 'Every lesson of this package was held' }, { ok: true }]);
      expect(await balance()).toBe(0);
    });

    it('stays refunded when inFakt keeps reporting the invoice as paid', async () => {
      const purchaseId = await paidSale();
      await refundPackagePurchase({ purchaseId });
      await settlePurchase(fx.service as Parameters<typeof settlePurchase>[0], {
        purchaseId,
        method: 'infakt',
        paidAt: new Date().toISOString(),
        actorId: null,
      });
      expect(await saleRow(purchaseId)).toMatchObject({ status: 'refunded' });
      expect(await balance()).toBe(0);
    });
  });

  describe('correctLessonBalance', () => {
    it('adds and takes lessons with the reason in the history', async () => {
      await actAs(fx.teacherA);
      const correct = (delta: number | string, note = 'Saldo sprzed Strummy') =>
        correctLessonBalance({ studentId: fx.studentA1.id, delta, note });
      await expect(correct('3')).resolves.toEqual({ ok: true });
      await expect(correct(-1)).resolves.toEqual({ ok: true });
      expect(await balance()).toBe(2);
      for (const refused of [correct(0), correct(1.5), correct(101), correct(1, '  ')]) {
        await expect(refused).resolves.toEqual({ error: 'Invalid request' });
      }
      const { data } = await fx.service
        .from('lesson_credit_entries')
        .select('delta, reason, note, created_by')
        .eq('student_id', fx.studentA1.id)
        .eq('delta', 3);
      expect(data).toEqual([
        { delta: 3, reason: 'manual', note: 'Saldo sprzed Strummy', created_by: fx.teacherA.id },
      ]);
    });

    it('is refused to an admin who does not teach the student', async () => {
      await actAs(fx.teacherB);
      await expect(
        correctLessonBalance({ studentId: fx.studentA1.id, delta: 5, note: 'nie moje' })
      ).resolves.toEqual({ error: 'Student not found' });
      const { count } = await fx.service
        .from('lesson_credit_entries')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', fx.studentA1.id);
      expect(count).toBe(0);
    });
  });

  it("another teacher cannot undo or refund this teacher's sale", async () => {
    const purchaseId = await paidSale();
    await actAs(fx.teacherB);
    await expect(undoPackagePayment({ purchaseId })).resolves.toEqual({
      error: 'Purchase not found',
    });
    await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({
      error: 'Purchase not found',
    });
    expect(await saleRow(purchaseId)).toMatchObject({ status: 'paid' });
  });

  it.each([
    ['a student', () => actAs(fx.studentA1), 'Only an admin can manage billing'],
    [
      'a teacher who is not an admin',
      () => actAs(plainTeacher),
      'Only an admin can manage billing',
    ],
    ['an anonymous visitor', async () => actAsAnonymous(), 'Unauthorized'],
    ['a demo teacher account', () => actAs(demoTeacher), TEST_ACCOUNT_MUTATION_ERROR],
  ])('refuses %s', async (_who, signIn, error) => {
    const purchaseId = await paidSale();
    await signIn();
    await expect(undoPackagePayment({ purchaseId })).resolves.toEqual({ error });
    await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({ error });
    await expect(
      correctLessonBalance({ studentId: fx.studentA1.id, delta: 5, note: 'sam sobie' })
    ).resolves.toEqual({ error });
    expect(await balance()).toBe(4);
  });
});
