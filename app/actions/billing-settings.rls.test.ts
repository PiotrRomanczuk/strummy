/**
 * The price-list and billing-settings server actions, called under real
 * sessions (`actAs`) against the real dev stack. The billing tables have no
 * write policy, so these actions write with the service role: their own
 * checks (role, ownership by `teacher_id`, input bounds) are the whole access
 * control. Every assertion reads the rows back with the service role.
 *
 * @see app/actions/billing-settings.ts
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
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { saveBillingSettings, saveLessonPackage, setLessonPackageActive } from './billing-settings';

type Login = { email: string; password: string; id: string; userId: string };

describeIfRls('billing settings actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: Login;
  /** A teacher with no admin flag: every billing action refuses them. */
  let plainTeacher: Login;
  let packageB: string;

  const packagesOf = async (teacherId: string) => {
    const { data } = await fx.service
      .from('lesson_packages')
      .select('id, name, lesson_count, price_cents, is_active, teacher_id')
      .eq('teacher_id', teacherId)
      .order('created_at');
    return data ?? [];
  };
  const settingsOf = async (teacherId: string) => {
    const { data } = await fx.service
      .from('billing_settings')
      .select('billing_start_on, payment_term_days')
      .eq('teacher_id', teacherId)
      .maybeSingle();
    return data;
  };
  const lessonEntries = async () => {
    const { data } = await fx.service
      .from('lesson_credit_entries')
      .select('delta, reason')
      .eq('student_id', fx.studentA1.id)
      .eq('reason', 'lesson');
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB]) {
      // Only an admin runs billing; the actions stay pinned to their own rows.
      await updateRow(fx.service, 'profiles', user.id, { is_development: false, is_admin: true });
    }
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `settings-demo-${tag}`);
    plainTeacher = await createRlsUser(
      fx.service,
      'teacher',
      `billing-plain-${Date.now().toString(36)}`,
      {
        is_development: false,
      }
    );
    packageB = await seedRow(fx.service, 'lesson_packages', {
      teacher_id: fx.teacherB.id,
      name: 'B karnet 8',
      lesson_count: 8,
      price_cents: 80000,
    });
  }, 60_000);

  afterAll(async () => {
    for (const user of [demoTeacher, plainTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  describe('saveLessonPackage', () => {
    it('adds a package under the caller: name trimmed, price converted to grosze', async () => {
      await actAs(fx.teacherA);
      await expect(
        saveLessonPackage({ name: ' Karnet 4 ', lessonCount: '4', price: '480,50' })
      ).resolves.toEqual({ ok: true });

      expect(await packagesOf(fx.teacherA.id)).toEqual([
        expect.objectContaining({
          name: 'Karnet 4',
          lesson_count: 4,
          price_cents: 48050,
          is_active: true,
          teacher_id: fx.teacherA.id,
        }),
      ]);
    });

    it.each([
      [
        'a price with three decimals',
        { name: 'x', lessonCount: 4, price: '10,999' },
        'Invalid price',
      ],
      ['a negative price', { name: 'x', lessonCount: 4, price: '-5' }, 'Invalid price'],
      ['a price that is text', { name: 'x', lessonCount: 4, price: 'abc' }, 'Invalid price'],
      ['zero lessons', { name: 'x', lessonCount: 0, price: '100' }, 'Invalid package'],
      ['101 lessons', { name: 'x', lessonCount: 101, price: '100' }, 'Invalid package'],
      [
        'a fractional lesson count',
        { name: 'x', lessonCount: 2.5, price: '100' },
        'Invalid package',
      ],
      ['a blank name', { name: '   ', lessonCount: 4, price: '100' }, 'Invalid package'],
      [
        'a name over 80 characters',
        { name: 'x'.repeat(81), lessonCount: 4, price: '100' },
        'Invalid package',
      ],
    ])('refuses %s and writes nothing', async (_case, input, error) => {
      await actAs(fx.teacherA);
      const before = (await packagesOf(fx.teacherA.id)).length;
      await expect(saveLessonPackage(input)).resolves.toEqual({ error });
      expect(await packagesOf(fx.teacherA.id)).toHaveLength(before);
    });

    it('edits the own package in place', async () => {
      await actAs(fx.teacherA);
      const [own] = await packagesOf(fx.teacherA.id);
      await expect(
        saveLessonPackage({
          id: own.id,
          name: 'Karnet 4 (nowa cena)',
          lessonCount: 4,
          price: '500',
        })
      ).resolves.toEqual({ ok: true });
      const [after] = await packagesOf(fx.teacherA.id);
      expect(after).toMatchObject({ id: own.id, name: 'Karnet 4 (nowa cena)', price_cents: 50000 });
    });

    it("cannot edit another teacher's package, and does not steal it", async () => {
      await actAs(fx.teacherA);
      await expect(
        saveLessonPackage({ id: packageB, name: 'hijacked', lessonCount: 1, price: '1' })
      ).resolves.toEqual({ error: 'Package not found' });
      expect(await packagesOf(fx.teacherB.id)).toEqual([
        expect.objectContaining({ id: packageB, name: 'B karnet 8', price_cents: 80000 }),
      ]);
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
        saveLessonPackage({ name: 'sneaky', lessonCount: 1, price: '1' })
      ).resolves.toEqual({ error });
      const { data } = await fx.service.from('lesson_packages').select('id').eq('name', 'sneaky');
      expect(data).toEqual([]);
    });
  });

  describe('setLessonPackageActive', () => {
    it('takes the own package off sale and puts it back', async () => {
      await actAs(fx.teacherA);
      const [own] = await packagesOf(fx.teacherA.id);
      await expect(setLessonPackageActive(own.id, false)).resolves.toEqual({ ok: true });
      expect((await packagesOf(fx.teacherA.id))[0].is_active).toBe(false);
      await expect(setLessonPackageActive(own.id, true)).resolves.toEqual({ ok: true });
      expect((await packagesOf(fx.teacherA.id))[0].is_active).toBe(true);
    });

    it("cannot switch another teacher's package", async () => {
      await actAs(fx.teacherA);
      await expect(setLessonPackageActive(packageB, false)).resolves.toEqual({
        error: 'Package not found',
      });
      expect((await packagesOf(fx.teacherB.id))[0].is_active).toBe(true);
    });

    it('refuses a student and a malformed id', async () => {
      await actAs(fx.studentA1);
      await expect(setLessonPackageActive(packageB, false)).resolves.toEqual({
        error: 'Only an admin can manage billing',
      });
      await actAs(fx.teacherA);
      await expect(setLessonPackageActive('not-a-uuid', false)).resolves.toEqual({
        error: 'Invalid request',
      });
    });
  });

  describe('saveBillingSettings', () => {
    it('saves for the caller only and leaves another teacher untouched', async () => {
      await actAs(fx.teacherA);
      await expect(
        saveBillingSettings({ billingStartOn: '2026-11-01', paymentTermDays: '14' })
      ).resolves.toEqual({ ok: true });
      expect(await settingsOf(fx.teacherA.id)).toEqual({
        billing_start_on: '2026-11-01',
        payment_term_days: 14,
      });
      expect(await settingsOf(fx.teacherB.id)).toBeNull();
    });

    it.each([
      ['91 days', { billingStartOn: '', paymentTermDays: 91 }],
      ['a negative term', { billingStartOn: '', paymentTermDays: -1 }],
      [
        'a start date that is not a date string',
        { billingStartOn: '1.11.2026', paymentTermDays: 7 },
      ],
    ])('refuses %s and keeps the saved settings', async (_case, input) => {
      await actAs(fx.teacherA);
      await expect(saveBillingSettings(input)).resolves.toEqual({ error: 'Invalid settings' });
      expect(await settingsOf(fx.teacherA.id)).toEqual({
        billing_start_on: '2026-11-01',
        payment_term_days: 14,
      });
    });

    it('saves, keeps, refuses and clears the price of the first lesson', async () => {
      const priceOf = async () => {
        const { data } = await fx.service
          .from('billing_settings')
          .select('first_lesson_price_cents')
          .eq('teacher_id', fx.teacherA.id)
          .single();
        return data?.first_lesson_price_cents;
      };
      const save = (firstLessonPrice?: string) =>
        saveBillingSettings({
          billingStartOn: '2026-11-01',
          paymentTermDays: 14,
          ...(firstLessonPrice === undefined ? {} : { firstLessonPrice }),
        });
      await actAs(fx.teacherA);
      await expect(save('99,50')).resolves.toEqual({ ok: true });
      expect(await priceOf()).toBe(9950);
      await expect(save()).resolves.toEqual({ ok: true });
      expect(await priceOf()).toBe(9950);
      await expect(save('99o')).resolves.toEqual({ error: 'Invalid price' });
      expect(await priceOf()).toBe(9950);
      await expect(save('')).resolves.toEqual({ ok: true });
      expect(await priceOf()).toBeNull();
    });

    it('saves the transfer details, clears them, and keeps them when they are left out', async () => {
      const saved = async () => {
        const { data } = await fx.service
          .from('billing_settings')
          .select('transfer_instructions')
          .eq('teacher_id', fx.teacherA.id)
          .single();
        return data?.transfer_instructions;
      };
      const save = (extra: { transferInstructions?: string }) =>
        saveBillingSettings({ billingStartOn: '2026-11-01', paymentTermDays: 14, ...extra });
      await actAs(fx.teacherA);
      await save({ transferInstructions: '  Konto RLS  ' });
      expect(await saved()).toBe('Konto RLS');
      await save({});
      expect(await saved()).toBe('Konto RLS');
      await expect(save({ transferInstructions: 'x'.repeat(501) })).resolves.toEqual({
        error: 'Invalid settings',
      });
      await save({ transferInstructions: '' });
      expect(await saved()).toBeNull();
    });

    it('moving the start date rebuilds held-lesson entries and keeps purchase credit', async () => {
      await updateRow(fx.service, 'lessons', fx.lessonA.id, {
        status: 'COMPLETED',
        scheduled_at: '2026-11-20T10:00:00Z',
      });
      // Settings were saved before this lesson was held: the trigger already charged it.
      expect(await lessonEntries()).toEqual([{ delta: -1, reason: 'lesson' }]);
      const purchaseId = await seedRow(fx.service, 'package_purchases', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        payer_id: fx.studentA1.id,
        description: 'karnet',
        lesson_count: 4,
        amount_cents: 48000,
        status: 'paid',
        paid_at: new Date().toISOString(),
      });
      await seedRow(fx.service, 'lesson_credit_entries', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        delta: 4,
        reason: 'purchase',
        purchase_id: purchaseId,
      });

      await actAs(fx.teacherA);
      await saveBillingSettings({ billingStartOn: '2026-12-01', paymentTermDays: 14 });
      expect(await lessonEntries()).toEqual([]);

      await saveBillingSettings({ billingStartOn: '2026-11-01', paymentTermDays: 14 });
      expect(await lessonEntries()).toEqual([{ delta: -1, reason: 'lesson' }]);

      await saveBillingSettings({ billingStartOn: '', paymentTermDays: 14 });
      expect(await lessonEntries()).toEqual([]);
      expect((await settingsOf(fx.teacherA.id))?.billing_start_on).toBeNull();

      const { data: purchaseCredit } = await fx.service
        .from('lesson_credit_entries')
        .select('delta')
        .eq('purchase_id', purchaseId);
      expect(purchaseCredit).toEqual([{ delta: 4 }]);
    });

    it('does not answer ok when the lesson entries could not be rebuilt', async () => {
      await actAs(fx.teacherA);
      const result = await withFailingRequest(
        { method: 'POST', table: 'rpc/rebuild_lesson_credit_entries' },
        () => saveBillingSettings({ billingStartOn: '', paymentTermDays: 14 })
      );
      expect(result).toEqual({ error: expect.any(String) });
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
        saveBillingSettings({ billingStartOn: '2020-01-01', paymentTermDays: 0 })
      ).resolves.toEqual({ error });
      expect(await settingsOf(fx.teacherA.id)).toMatchObject({ payment_term_days: 14 });
    });
  });
});
