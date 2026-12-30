/**
 * Packages with a validity period on the real dev stack: the price list, the
 * sale, the payment that starts the clock, the daily job and the teacher's
 * change of the last day.
 *
 * @see supabase/migrations/20261225160000_package_validity.sql
 * @see supabase/migrations/20261225180000_refund_per_package.sql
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
import { addDays, warsawToday } from '@/lib/services/billing/billing-dates';
import { settlePurchase } from '@/lib/services/billing/invoice-settle';
import { getFamilyBilling } from '@/lib/services/billing/family-billing-queries';
import { runPackageExpiryJob } from '@/lib/services/billing/package-expiry';
import { refundPackagePurchase, undoPackagePayment } from './billing-corrections';
import { createPackagePurchase, markPackagePurchasePaid } from './billing-purchases';
import { saveLessonPackage } from './billing-settings';
import { setPackageExpiry } from './billing-validity';

type Login = { email: string; password: string; id: string; userId: string };

describeIfRls('package validity on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: Login;

  const today = () => warsawToday(new Date());
  /** Noon UTC, so the Warsaw day is the same in summer and winter. */
  const daysAgo = (days: number) => `${addDays(today(), -days)}T12:00:00Z`;

  const sale = async (paidDaysAgo: number, validDays: number | null, lessonCount = 4) => {
    const purchaseId = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: `RLS karnet ${lessonCount}`,
      lesson_count: lessonCount,
      amount_cents: 48000,
      valid_days: validDays,
    });
    const settled = await settlePurchase(fx.service as never, {
      purchaseId,
      method: 'transfer',
      paidAt: daysAgo(paidDaysAgo),
      actorId: null,
    });
    expect(settled).not.toHaveProperty('error');
    return purchaseId;
  };
  const heldLesson = (days: number) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      scheduled_at: daysAgo(days),
      status: 'COMPLETED',
    });
  const expire = async (onDay = today()) => {
    const { error } = await fx.service.rpc('apply_package_expiry', {
      p_teacher_id: fx.teacherA.id,
      p_student_id: fx.studentA1.id,
      p_today: onDay,
    });
    expect(error).toBeNull();
  };
  const entries = async () => {
    const { data } = await fx.service
      .from('lesson_credit_entries')
      .select('id, delta, reason, purchase_id')
      .eq('student_id', fx.studentA1.id)
      .eq('teacher_id', fx.teacherA.id);
    return data ?? [];
  };
  const balance = async () => (await entries()).reduce((sum, row) => sum + row.delta, 0);
  const expired = async (purchaseId: string) =>
    (await entries()).find((row) => row.reason === 'expiry' && row.purchase_id === purchaseId)
      ?.delta ?? 0;
  const lastDay = async (id: string) => {
    const { data } = await fx.service
      .from('package_purchases')
      .select('valid_days, expires_on')
      .eq('id', id)
      .single();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // Only an admin runs billing; teacher B stays a plain teacher.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
    demoTeacher = await createRlsUser(
      fx.service,
      'teacher',
      `billing-valid-${Date.now().toString(36)}`
    );
    const { error } = await fx.service
      .from('billing_settings')
      .insert({ teacher_id: fx.teacherA.id, billing_start_on: addDays(today(), -200) });
    if (error) throw error;
  }, 60_000);

  beforeEach(async () => {
    const student = fx.studentA1.id;
    await fx.service.from('lesson_credit_entries').delete().eq('student_id', student);
    await fx.service.from('package_purchases').delete().eq('student_id', student);
    await fx.service.from('lessons').delete().eq('student_id', student);
  });

  afterAll(async () => {
    if (demoTeacher) await fx.service.auth.admin.deleteUser(demoTeacher.userId);
    await fx?.cleanup();
  });

  it('is copied from the price list and starts on the day of the payment', async () => {
    await actAs(fx.teacherA);
    const input = { name: 'RLS 30 dni', lessonCount: 4, price: '480' };
    await expect(saveLessonPackage({ ...input, validDays: '0' })).resolves.toEqual({
      error: 'Invalid package',
    });
    await expect(saveLessonPackage({ ...input, validDays: '30' })).resolves.toEqual({ ok: true });
    const { data: pkg } = await fx.service
      .from('lesson_packages')
      .select('id, valid_days')
      .eq('teacher_id', fx.teacherA.id)
      .single();
    expect(pkg?.valid_days).toBe(30);

    const sold = await createPackagePurchase({
      studentId: fx.studentA1.id,
      packageId: pkg?.id ?? '',
    });
    const purchaseId = 'purchaseId' in sold ? sold.purchaseId : '';
    expect(await lastDay(purchaseId)).toEqual({ valid_days: 30, expires_on: null });

    // A later change of the price list does not touch the sale.
    await saveLessonPackage({ ...input, id: pkg?.id, validDays: '' });
    await markPackagePurchasePaid({ purchaseId, method: 'cash' });
    expect(await lastDay(purchaseId)).toEqual({
      valid_days: 30,
      expires_on: addDays(today(), 30),
    });

    await undoPackagePayment({ purchaseId });
    expect(await lastDay(purchaseId)).toEqual({ valid_days: 30, expires_on: null });
  });

  describe('after the last day', () => {
    it('only the lessons not held leave the balance, once', async () => {
      const purchaseId = await sale(31, 30);
      await heldLesson(20);
      await expire(addDays(today(), -1));
      expect(await balance()).toBe(3); // The last day still counts.

      await expire();
      await expire();
      expect(await expired(purchaseId)).toBe(-3);
      expect(await balance()).toBe(0);
    });

    it('the daily job also corrects a package that expired long ago', async () => {
      const purchaseId = await sale(190, 30);
      await runPackageExpiryJob();
      expect(await expired(purchaseId)).toBe(-4);
      await heldLesson(170);
      await runPackageExpiryJob();
      expect(await expired(purchaseId)).toBe(-3);
      expect(await balance()).toBe(0);
    });

    it('a package without a limit keeps its lessons', async () => {
      await sale(300, null);
      await expire();
      expect(await balance()).toBe(4);
    });

    it('a lesson held in time and confirmed late takes its credit back', async () => {
      const purchaseId = await sale(40, 30);
      await expire();
      expect(await expired(purchaseId)).toBe(-4);
      await heldLesson(15);
      expect(await balance()).toBe(-1);
      await expire();
      expect(await expired(purchaseId)).toBe(-3);
      expect(await balance()).toBe(0);
    });

    it('a lesson held later is owed', async () => {
      const purchaseId = await sale(40, 30);
      await heldLesson(5);
      await expire();
      expect(await expired(purchaseId)).toBe(-4);
      expect(await balance()).toBe(-1);
    });

    it('lessons held before the payment are covered first', async () => {
      await heldLesson(45);
      await heldLesson(42);
      const purchaseId = await sale(40, 30);
      await expire();
      expect(await expired(purchaseId)).toBe(-2);
      expect(await balance()).toBe(0);
    });

    it('lessons come off the package that expires first, not off the others', async () => {
      await sale(60, null, 2);
      const short = await sale(40, 30);
      for (const days of [30, 25, 20]) await heldLesson(days);
      await expire();
      expect(await expired(short)).toBe(-1);
      expect(await balance()).toBe(2);
    });

    it('credits added by hand never expire', async () => {
      const purchaseId = await sale(40, 30);
      await seedRow(fx.service, 'lesson_credit_entries', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        delta: 2,
        reason: 'manual',
        note: 'RLS',
      });
      await expire();
      expect(await expired(purchaseId)).toBe(-4);
      expect(await balance()).toBe(2);
    });

    it('there is nothing to refund', async () => {
      const purchaseId = await sale(40, 30);
      await sale(1, null);
      await actAs(fx.teacherA);
      await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({
        error: 'The package has expired',
      });
      expect(await balance()).toBe(8); // Refused also before the daily job has run.
    });

    it('another package that has just expired is not refunded with this one', async () => {
      const old = await sale(40, 30);
      const purchaseId = await sale(35, null);
      await heldLesson(5);
      await actAs(fx.teacherA);
      // The daily job has not run yet: seven lessons on the balance, four of them expired.
      expect(await balance()).toBe(7);
      await expect(refundPackagePurchase({ purchaseId })).resolves.toEqual({ ok: true });
      expect((await entries()).find((row) => row.reason === 'refund')?.delta).toBe(-3);
      await expire();
      expect(await expired(old)).toBe(-4);
      expect(await balance()).toBe(0);
    });

    it('a refund does not move the lessons already held to another package', async () => {
      const unlimited = await sale(20, null);
      const limited = await sale(10, 30);
      await heldLesson(5);
      await heldLesson(4);
      await actAs(fx.teacherA);
      await expect(refundPackagePurchase({ purchaseId: limited })).resolves.toEqual({ ok: true });
      expect(await balance()).toBe(4);
      await expect(refundPackagePurchase({ purchaseId: unlimited })).resolves.toEqual({ ok: true });
      expect(await balance()).toBe(0);
    });

    it('the payment can still be taken back, with the expiry', async () => {
      const purchaseId = await sale(40, 30);
      await expire();
      await actAs(fx.teacherA);
      await expect(undoPackagePayment({ purchaseId })).resolves.toEqual({ ok: true });
      expect(await entries()).toEqual([]);
    });

    it('the daily job does it for every account', async () => {
      const purchaseId = await sale(40, 30);
      const report = await runPackageExpiryJob();
      expect(report).toMatchObject({ success: true });
      expect(report.accounts).toBeGreaterThanOrEqual(1);
      expect(await expired(purchaseId)).toBe(-4);
    });
  });

  describe('setPackageExpiry', () => {
    it('brings expired lessons back with a later day, and takes them again', async () => {
      const purchaseId = await sale(40, 30);
      await expire();
      await actAs(fx.teacherA);
      const move = (expiresOn: string) => setPackageExpiry({ purchaseId, expiresOn });

      await expect(move(today())).resolves.toEqual({ ok: true });
      expect(await balance()).toBe(4);
      await expect(move(addDays(today(), -1))).resolves.toEqual({ ok: true });
      expect(await balance()).toBe(0);
      await expect(move('')).resolves.toEqual({ ok: true });
      expect(await lastDay(purchaseId)).toEqual({ valid_days: 30, expires_on: null });
      expect(await balance()).toBe(4);
    });

    it('longer validity of one package always helps, also next to another', async () => {
      const older = await sale(60, 30);
      const newer = await sale(35, 30);
      for (const days of [20, 15, 10, 8]) await heldLesson(days);
      await expire();
      expect([await expired(older), await expired(newer)]).toEqual([-4, 0]);
      await actAs(fx.teacherA);
      await setPackageExpiry({ purchaseId: older, expiresOn: addDays(today(), 10) });
      expect(await balance()).toBe(4);
    });

    it('refuses a day before the payment, an unpaid sale and a bad date', async () => {
      const purchaseId = await sale(10, 30);
      await actAs(fx.teacherA);
      await expect(
        setPackageExpiry({ purchaseId, expiresOn: addDays(today(), -11) })
      ).resolves.toEqual({ error: 'The last day is before the payment' });
      await expect(setPackageExpiry({ purchaseId, expiresOn: '2026-02-31' })).resolves.toEqual({
        error: 'Invalid request',
      });
      await undoPackagePayment({ purchaseId });
      await expect(setPackageExpiry({ purchaseId, expiresOn: today() })).resolves.toEqual({
        error: 'Purchase is not paid',
      });
    });

    it('is only for the teacher who sold it', async () => {
      const purchaseId = await sale(10, 30);
      const before = await lastDay(purchaseId);
      const attempt = () => setPackageExpiry({ purchaseId, expiresOn: '' });

      await actAs(fx.teacherB);
      await expect(attempt()).resolves.toEqual({ error: 'Only an admin can manage billing' });
      try {
        await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_admin: true });
        await actAs(fx.teacherB);
        await expect(attempt()).resolves.toEqual({ error: 'Purchase not found' });
      } finally {
        await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_admin: false });
      }
      await actAs(fx.studentA1);
      await expect(attempt()).resolves.toHaveProperty('error');
      await actAs(demoTeacher);
      await expect(attempt()).resolves.toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
      actAsAnonymous();
      await expect(attempt()).resolves.toHaveProperty('error');
      expect(await lastDay(purchaseId)).toEqual(before);
    });
  });

  it('the family sees the first day on which lessons will be lost, not that of a used-up package', async () => {
    await sale(10, null);
    await sale(10, 60, 1);
    await sale(10, 30, 1);
    await actAs(fx.studentA1);
    const nextExpiry = async () => (await getFamilyBilling(fx.studentA1.id)).accounts[0].nextExpiry;
    expect(await nextExpiry()).toBe(addDays(today(), 20));
    await heldLesson(5);
    expect(await nextExpiry()).toBe(addDays(today(), 50));
    await heldLesson(4);
    expect(await nextExpiry()).toBeNull();
    await actAs(fx.teacherB);
    expect((await getFamilyBilling(fx.studentA1.id)).accounts).toEqual([]);
  });

  it('no signed-in person can call the database functions', async () => {
    const pair = { p_teacher_id: fx.teacherA.id, p_student_id: fx.studentA1.id, p_today: today() };
    for (const { client } of [fx.teacherA, fx.studentA1]) {
      const calls = await Promise.all([
        client.rpc('apply_package_expiry', pair),
        client.rpc('package_expiry_amounts', pair),
        client.rpc('package_lessons_left', pair),
        client.rpc('apply_due_package_expiries', { p_today: today() }),
        client.rpc('set_package_expiry', {
          p_purchase_id: fx.studentA1.id,
          p_teacher_id: fx.teacherA.id,
          p_expires_on: today(),
          p_today: today(),
        }),
      ]);
      expect(calls.map((call) => call.error?.code)).toEqual(Array(5).fill('42501'));
    }
  });
});
