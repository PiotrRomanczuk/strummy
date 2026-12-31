/**
 * Selling a package, recording its payment and withdrawing it — the real
 * server actions, called under real sessions (`actAs`), writing to the real
 * dev stack. The billing tables have no write policy, so the actions write
 * with the service role and their own checks are the whole access control:
 * every assertion reads the rows back with the service role.
 *
 * Replaces the mocked billing-purchases.test.ts, which could only check the
 * filters it was handed and simulated the duplicate-credit error by hand.
 *
 * @see app/actions/billing-purchases.ts
 */
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { loadSale } from '@/lib/services/billing/package-sale';
import { createAdminClient } from '@/lib/supabase/admin';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { dueOnFor, warsawToday } from '@/lib/services/billing/billing-dates';
import {
  cancelPackagePurchase,
  createPackagePurchase,
  markPackagePurchasePaid,
} from '../billing-purchases';

type Login = { email: string; password: string; id: string; userId: string };

describeIfRls('billing purchase actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let demoTeacher: Login;
  /** A teacher with no admin flag: every billing action refuses them. */
  let plainTeacher: Login;
  const pkg = { four: '', retired: '', ten: '', admin: '' };

  const purchaseRow = async (id: string) => {
    const { data } = await fx.service.from('package_purchases').select('*').eq('id', id).single();
    return data as Record<string, unknown>;
  };
  const creditsFor = async (purchaseId: string) => {
    const { data } = await fx.service
      .from('lesson_credit_entries')
      .select('delta, reason, student_id, teacher_id')
      .eq('purchase_id', purchaseId);
    return data ?? [];
  };
  /** A sale teacher A made to student A1, still waiting for payment. */
  const pendingPurchase = () =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      package_id: pkg.four,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { service, teacherA, teacherB } = fx;
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [teacherA, teacherB]) {
      // Only an admin runs billing; the actions stay pinned to their own rows.
      await updateRow(service, 'profiles', user.id, { is_development: false, is_admin: true });
    }
    await updateRow(service, 'profiles', fx.studentA1.id, { is_development: false });
    admin = await createRlsUser(service, 'admin', `billing-${tag}`, { is_development: false });
    demoTeacher = await createRlsUser(service, 'teacher', `billing-demo-${tag}`);
    plainTeacher = await createRlsUser(
      fx.service,
      'teacher',
      `billing-plain-${Date.now().toString(36)}`,
      {
        is_development: false,
      }
    );

    const packageOf = (teacher_id: string, lesson_count: number, is_active = true) =>
      seedRow(service, 'lesson_packages', {
        teacher_id,
        name: `RLS karnet ${lesson_count}`,
        lesson_count,
        price_cents: lesson_count * 12000,
        is_active,
      });
    pkg.four = await packageOf(teacherA.id, 4);
    pkg.retired = await packageOf(teacherA.id, 1, false);
    pkg.ten = await packageOf(teacherB.id, 10);
    pkg.admin = await packageOf(admin.id, 2);
    const settings = await service
      .from('billing_settings')
      .insert({ teacher_id: teacherA.id, payment_term_days: 14 });
    if (settings.error) throw new Error(`seed billing_settings failed: ${settings.error.message}`);
  }, 60_000);

  afterAll(async () => {
    for (const user of [admin, demoTeacher, plainTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  describe('createPackagePurchase', () => {
    it('sells at the list price, fixed into the sale, due after the payment term', async () => {
      await actAs(fx.teacherA);
      const result = await createPackagePurchase({
        studentId: fx.studentA1.id,
        packageId: pkg.four,
      });
      if (!('purchaseId' in result)) throw new Error(result.error);

      expect(await purchaseRow(result.purchaseId)).toMatchObject({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        payer_id: fx.studentA1.id,
        package_id: pkg.four,
        description: 'RLS karnet 4',
        lesson_count: 4,
        amount_cents: 48000,
        status: 'pending',
        invoice_status: 'skipped',
        created_by: fx.teacherA.id,
        due_on: dueOnFor(new Date(), 14),
      });
      expect(revalidatedPaths).toContain(`/dashboard/users/${fx.studentA1.id}`);
    });

    it("names the linked parent as the payer, and the parent sees the child's sale", async () => {
      const parent = await createSignedInRlsUser(fx.service, 'student', 'billing-payer', {
        is_student: false,
        is_parent: true,
      });
      try {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
        await actAs(fx.teacherA);
        const result = await createPackagePurchase({
          studentId: fx.studentA1.id,
          packageId: pkg.four,
        });
        if (!('purchaseId' in result)) throw new Error(result.error);
        const { data } = await parent.client
          .from('package_purchases')
          .select('student_id, payer_id')
          .eq('id', result.purchaseId);
        expect(data).toEqual([{ student_id: fx.studentA1.id, payer_id: parent.id }]);
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: null });
        await fx.service.auth.admin.deleteUser(parent.userId);
      }
    });

    it("prices by the student's own rate when there is one", async () => {
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: 100 });
      try {
        await actAs(fx.teacherA);
        const result = await createPackagePurchase({
          studentId: fx.studentA1.id,
          packageId: pkg.four,
        });
        if (!('purchaseId' in result)) throw new Error(result.error);
        expect(await purchaseRow(result.purchaseId)).toMatchObject({ amount_cents: 40000 });
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: null });
      }
    });

    it('refuses a sale the database cannot hold and saves nothing', async () => {
      // 300 000 zł a lesson × 100 lessons = 3e9 grosze: past integer `amount_cents`.
      const hundred = await seedRow(fx.service, 'lesson_packages', {
        teacher_id: fx.teacherA.id,
        name: 'RLS karnet 100',
        lesson_count: 100,
        price_cents: 1_200_000,
      });
      await fx.service
        .from('billing_settings')
        .update({ billing_start_on: null })
        .eq('teacher_id', fx.teacherA.id);
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: 300_000 });
      try {
        await actAs(fx.teacherA);
        const result = await createPackagePurchase({
          studentId: fx.studentA1.id,
          packageId: hundred,
        });
        expect(result).toEqual({ error: 'Could not save' });
        const { data } = await fx.service
          .from('package_purchases')
          .select('id')
          .eq('package_id', hundred);
        expect(data).toEqual([]);
        // Nothing was sold, so held lessons do not start to count either.
        const { data: settings } = await fx.service
          .from('billing_settings')
          .select('billing_start_on')
          .eq('teacher_id', fx.teacherA.id)
          .single();
        expect(settings).toEqual({ billing_start_on: null });
      } finally {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: null });
        await fx.service.from('lesson_packages').delete().eq('id', hundred);
      }
    });

    it.each([
      ['a package taken off sale', () => pkg.retired, () => fx.studentA1.id, 'Package not found'],
      ["another teacher's package", () => pkg.ten, () => fx.studentA1.id, 'Package not found'],
      [
        'a profile that is not a student',
        () => pkg.four,
        () => fx.teacherB.id,
        'Student not found',
      ],
    ])('refuses %s and writes nothing', async (_case, packageId, studentId, error) => {
      await actAs(fx.teacherA);
      await expect(
        createPackagePurchase({ studentId: studentId(), packageId: packageId() })
      ).resolves.toEqual({ error });
      const { count } = await fx.service
        .from('package_purchases')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', studentId())
        .eq('package_id', packageId());
      expect(count).toBe(0);
    });

    it("a sale made without the admin flag, as an online booking does, needs the teacher's own student", async () => {
      const request = { teacherId: fx.teacherA.id, isAdmin: false, packageId: pkg.four };
      const service = createAdminClient();
      await expect(loadSale(service, { ...request, studentId: fx.studentB1.id })).resolves.toEqual({
        error: 'Student not found',
      });
      await expect(
        loadSale(service, { ...request, studentId: fx.studentA1.id })
      ).resolves.toMatchObject({ student_id: fx.studentA1.id });
    });

    it('lets an admin sell their own package to any student', async () => {
      await actAs(admin);
      const result = await createPackagePurchase({
        studentId: fx.studentB1.id,
        packageId: pkg.admin,
      });
      expect(result).toEqual({ purchaseId: expect.any(String) });
    });

    describe('the day lessons start to count', () => {
      const startOf = async (teacherId: string) => {
        const { data } = await fx.service
          .from('billing_settings')
          .select('billing_start_on, payment_term_days')
          .eq('teacher_id', teacherId)
          .maybeSingle();
        return data;
      };
      const setStart = (teacherId: string, billing_start_on: string | null) =>
        fx.service
          .from('billing_settings')
          .update({ billing_start_on })
          .eq('teacher_id', teacherId);
      const lessonEntries = async (lessonId: string) => {
        const { data } = await fx.service
          .from('lesson_credit_entries')
          .select('delta')
          .eq('lesson_id', lessonId);
        return data;
      };
      const heldLesson = (at: Date) =>
        seedRow(fx.service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          scheduled_at: at.toISOString(),
          status: 'COMPLETED',
        });
      const sell = async () => {
        await actAs(fx.teacherA);
        return createPackagePurchase({ studentId: fx.studentA1.id, packageId: pkg.four });
      };

      it('is the day of the first sale when the teacher never set one', async () => {
        await setStart(fx.teacherA.id, null);
        const heldToday = await heldLesson(new Date());
        const heldBefore = await heldLesson(new Date(Date.now() - 3 * 86_400_000));
        expect(await lessonEntries(heldToday)).toEqual([]);

        await expect(sell()).resolves.toEqual({ purchaseId: expect.any(String) });

        expect(await startOf(fx.teacherA.id)).toEqual({
          billing_start_on: warsawToday(new Date()),
          payment_term_days: 14,
        });
        expect(await lessonEntries(heldToday)).toEqual([{ delta: -1 }]);
        expect(await lessonEntries(heldBefore)).toEqual([]);
        expect(await lessonEntries(await heldLesson(new Date()))).toEqual([{ delta: -1 }]);
      });

      it('stays as the teacher set it', async () => {
        await setStart(fx.teacherA.id, '2026-11-01');
        await sell();
        expect(await startOf(fx.teacherA.id)).toMatchObject({ billing_start_on: '2026-11-01' });
      });

      it('is set for a teacher with no settings row, with the default payment term', async () => {
        await fx.service.from('billing_settings').delete().eq('teacher_id', admin.id);
        await actAs(admin);
        await createPackagePurchase({ studentId: fx.studentB1.id, packageId: pkg.admin });
        expect(await startOf(admin.id)).toEqual({
          billing_start_on: warsawToday(new Date()),
          payment_term_days: 7,
        });
      });

      it('is not touched by a refused sale', async () => {
        await setStart(fx.teacherA.id, null);
        await actAs(fx.teacherA);
        await createPackagePurchase({ studentId: fx.teacherB.id, packageId: pkg.four });
        expect(await startOf(fx.teacherA.id)).toMatchObject({ billing_start_on: null });
      });
    });

    describe('the first lesson, sold on its own', () => {
      const sellFirst = (studentId = fx.studentA1.id) =>
        createPackagePurchase({ studentId, packageId: 'first_lesson' });
      const setPrice = (first_lesson_price_cents: number | null) =>
        fx.service
          .from('billing_settings')
          .update({ first_lesson_price_cents, billing_start_on: warsawToday(new Date()) })
          .eq('teacher_id', fx.teacherA.id);
      const balance = async () => {
        const { data } = await fx.service
          .from('lesson_credit_entries')
          .select('delta')
          .eq('student_id', fx.studentA1.id);
        return (data ?? []).reduce((sum, row) => sum + row.delta, 0);
      };
      const holdLesson = () =>
        seedRow(fx.service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          scheduled_at: new Date().toISOString(),
          status: 'COMPLETED',
        });

      /** A student nothing was sold to and who held no lesson yet. */
      const startOver = async () => {
        for (const table of ['package_purchases', 'lesson_credit_entries', 'lessons'] as const) {
          const { error } = await fx.service.from(table).delete().eq('student_id', fx.studentA1.id);
          if (error) throw new Error(error.message);
        }
      };

      it('is refused until it has a price', async () => {
        await setPrice(null);
        await actAs(fx.teacherA);
        await expect(sellFirst()).resolves.toEqual({ error: 'First lesson price is not set' });
      });

      it('leaves the package whole: it counts from the second lesson', async () => {
        await setPrice(9900);
        await startOver();
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: 150 });
        await actAs(fx.teacherA);
        const first = await sellFirst();
        await updateRow(fx.service, 'profiles', fx.studentA1.id, { lesson_rate: null });
        if (!('purchaseId' in first)) throw new Error(first.error);
        // Its own price, not the student's rate for the lessons after it.
        expect(await purchaseRow(first.purchaseId)).toMatchObject({
          kind: 'first_lesson',
          package_id: null,
          description: 'Pierwsza lekcja',
          lesson_count: 1,
          amount_cents: 9900,
        });
        await markPackagePurchasePaid({ purchaseId: first.purchaseId, method: 'transfer' });
        const four = await createPackagePurchase({
          studentId: fx.studentA1.id,
          packageId: pkg.four,
        });
        if (!('purchaseId' in four)) throw new Error(four.error);
        await markPackagePurchasePaid({ purchaseId: four.purchaseId, method: 'transfer' });

        await holdLesson();
        expect(await balance()).toBe(4);
        await holdLesson();
        expect(await balance()).toBe(3);
      });

      it('is sold once per student, and again after the sale was withdrawn', async () => {
        await setPrice(9900);
        await fx.service
          .from('package_purchases')
          .delete()
          .eq('student_id', fx.studentA1.id)
          .eq('kind', 'first_lesson');
        await actAs(fx.teacherA);
        const results = await Promise.all([sellFirst(), sellFirst()]);
        const sold = results.find((result) => 'purchaseId' in result);
        expect(results).toContainEqual({ error: 'First lesson already sold' });
        if (!sold || !('purchaseId' in sold)) throw new Error('neither sale went through');

        await cancelPackagePurchase({ purchaseId: sold.purchaseId });
        await expect(sellFirst()).resolves.toEqual({ purchaseId: expect.any(String) });
      });

      it('covers a first lesson held before the billing start, and nothing else', async () => {
        const { service, teacherA, studentA1 } = fx;
        await startOver();
        const heldDaysAgo = (days: number) =>
          seedRow(service, 'lessons', {
            teacher_id: teacherA.id,
            student_id: studentA1.id,
            scheduled_at: new Date(Date.now() - days * 86_400_000).toISOString(),
            status: 'COMPLETED',
          });
        const trial = await heldDaysAgo(3);
        await heldDaysAgo(2);
        await setPrice(9900);
        await actAs(teacherA);
        expect(await balance()).toBe(0);

        // Withdrawn, the sale takes its charge with it.
        const withdrawn = await sellFirst();
        if (!('purchaseId' in withdrawn)) throw new Error(withdrawn.error);
        expect(await balance()).toBe(-1);
        await cancelPackagePurchase({ purchaseId: withdrawn.purchaseId });
        expect(await balance()).toBe(0);

        const first = await sellFirst();
        if (!('purchaseId' in first)) throw new Error(first.error);
        await markPackagePurchasePaid({ purchaseId: first.purchaseId, method: 'transfer' });
        const four = await createPackagePurchase({ studentId: studentA1.id, packageId: pkg.four });
        if (!('purchaseId' in four)) throw new Error(four.error);
        await markPackagePurchasePaid({ purchaseId: four.purchaseId, method: 'transfer' });
        expect(await balance()).toBe(4);

        // Saving the settings rebuilds the ledger and an edit runs the trigger: the charge stays.
        await service.rpc('rebuild_lesson_credit_entries', { p_teacher_id: teacherA.id });
        await updateRow(service, 'lessons', trial, {
          scheduled_at: new Date(Date.now() - 4 * 86_400_000).toISOString(),
        });
        expect(await balance()).toBe(4);
        // The lesson turns out not to have taken place: the paid one is still to come.
        await updateRow(service, 'lessons', trial, { status: 'CANCELLED' });
        expect(await balance()).toBe(5);
      });

      it('is not sold to a profile that is not a student', async () => {
        await actAs(fx.teacherA);
        await expect(sellFirst(fx.teacherB.id)).resolves.toEqual({ error: 'Student not found' });
      });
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
      await signIn();
      await expect(
        createPackagePurchase({ studentId: fx.studentA1.id, packageId: pkg.four })
      ).resolves.toEqual({ error });
    });
  });

  describe('markPackagePurchasePaid', () => {
    it('marks the sale paid and credits its lessons once', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      await expect(markPackagePurchasePaid({ purchaseId, method: 'cash' })).resolves.toEqual({
        purchaseId,
      });

      const row = await purchaseRow(purchaseId);
      expect(row).toMatchObject({ status: 'paid', payment_method: 'cash' });
      expect(row.paid_at).not.toBeNull();
      expect(await creditsFor(purchaseId)).toEqual([
        { delta: 4, reason: 'purchase', student_id: fx.studentA1.id, teacher_id: fx.teacherA.id },
      ]);
    });

    it('credits once when five clicks arrive at the same time', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => markPackagePurchasePaid({ purchaseId, method: 'transfer' }))
      );
      expect(results).toEqual(Array(5).fill({ purchaseId }));
      expect(await creditsFor(purchaseId)).toHaveLength(1);
    });

    it('treats a retry after success as done, crediting nothing more', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      await markPackagePurchasePaid({ purchaseId, method: 'cash' });
      await expect(markPackagePurchasePaid({ purchaseId, method: 'other' })).resolves.toEqual({
        purchaseId,
      });
      expect(await purchaseRow(purchaseId)).toMatchObject({ payment_method: 'cash' });
      expect(await creditsFor(purchaseId)).toHaveLength(1);
    });

    it('refuses a cancelled sale without crediting it', async () => {
      const purchaseId = await pendingPurchase();
      await updateRow(fx.service, 'package_purchases', purchaseId, { status: 'cancelled' });
      await actAs(fx.teacherA);
      await expect(markPackagePurchasePaid({ purchaseId, method: 'cash' })).resolves.toEqual({
        error: 'Purchase is not awaiting payment',
      });
      expect(await creditsFor(purchaseId)).toEqual([]);
    });

    it("reports another teacher's sale as not found and leaves it untouched", async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherB);
      await expect(markPackagePurchasePaid({ purchaseId, method: 'cash' })).resolves.toEqual({
        error: 'Purchase not found',
      });
      expect(await purchaseRow(purchaseId)).toMatchObject({ status: 'pending', paid_at: null });
      expect(await creditsFor(purchaseId)).toEqual([]);
    });

    it('refuses ids that are not ids before touching the database', async () => {
      await actAs(fx.teacherA);
      const refused = { error: 'Invalid request' };
      await expect(createPackagePurchase({ studentId: 'x', packageId: 'y' })).resolves.toEqual(
        refused
      );
      await expect(cancelPackagePurchase({ purchaseId: 'x' })).resolves.toEqual(refused);
    });

    it('refuses a payment method a teacher cannot record by hand', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      await expect(
        markPackagePurchasePaid({ purchaseId, method: 'infakt' as 'cash' })
      ).resolves.toEqual({ error: 'Invalid request' });
      expect(await purchaseRow(purchaseId)).toMatchObject({ status: 'pending' });
    });
  });

  describe('cancelPackagePurchase', () => {
    it('withdraws a sale still waiting for payment', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      await expect(cancelPackagePurchase({ purchaseId })).resolves.toEqual({ purchaseId });
      expect(await purchaseRow(purchaseId)).toMatchObject({ status: 'cancelled' });
    });

    it('keeps a paid sale and its credit', async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherA);
      await markPackagePurchasePaid({ purchaseId, method: 'cash' });
      await expect(cancelPackagePurchase({ purchaseId })).resolves.toEqual({
        error: 'Purchase is not awaiting payment',
      });
      expect(await purchaseRow(purchaseId)).toMatchObject({ status: 'paid' });
      expect(await creditsFor(purchaseId)).toHaveLength(1);
    });

    it("cannot withdraw another teacher's sale", async () => {
      const purchaseId = await pendingPurchase();
      await actAs(fx.teacherB);
      await expect(cancelPackagePurchase({ purchaseId })).resolves.toEqual({
        error: 'Purchase is not awaiting payment',
      });
      expect(await purchaseRow(purchaseId)).toMatchObject({ status: 'pending' });
    });
  });
});
