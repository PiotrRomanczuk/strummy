/**
 * The billing reads on the real dev stack, made by the people who make them:
 * the teacher on a student's "Rozliczenia" tab, the student and the parent on
 * their own billing page. RLS decides what each of them sees, so every read
 * here runs under that person's real session (`actAs`) — a mocked client
 * could only echo the filters back.
 *
 * Scenario: student A1 has lessons with teachers A and B. A sold one package
 * (paid, +4), has two unpaid and one cancelled; A's lesson was held (-1, made
 * by the balance trigger). B gave A1 two lessons by hand (+2) and has one
 * unpaid package. Student B1 (B's only) shares a parent with A1.
 */
import { randomUUID } from 'node:crypto';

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
import { INFAKT_SANDBOX_URL } from '@/lib/invoicing';
import { createClient } from '@/lib/supabase/server';
import { getBillingSettings, getLessonPackages } from '../billing-queries';
import { getStudentAccount } from '../student-account-queries';
import { getStudentBilling } from '../student-billing-queries';
import { getBillingSummary, getFamilyBilling } from '../family-billing-queries';

describeIfRls('billing queries on the real database', () => {
  let fx: TwoTeacherFixture;
  let parent: { id: string; email: string; password: string; userId: string };
  const pkg = { four: '', eight: '', retired: '', ten: '' };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { service, teacherA, teacherB, studentA1, studentB1 } = fx;
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const parentUser = await createRlsUser(service, 'student', `billing-parent-${tag}`, {
      is_student: false,
      is_parent: true,
    });
    parent = parentUser;
    await updateRow(service, 'profiles', studentA1.id, {
      lesson_rate: 110,
      parent_id: parentUser.id,
    });
    await updateRow(service, 'profiles', studentB1.id, { parent_id: parentUser.id });
    await seedRow(service, 'lessons', {
      teacher_id: teacherB.id,
      student_id: studentA1.id,
      title: 'RLS billing lesson with B',
      scheduled_at: new Date().toISOString(),
    });

    const packageOf = (
      teacher_id: string,
      name: string,
      lesson_count: number,
      price_cents: number,
      is_active = true
    ) =>
      seedRow(service, 'lesson_packages', {
        teacher_id,
        name,
        lesson_count,
        price_cents,
        is_active,
      });
    pkg.four = await packageOf(teacherA.id, 'RLS karnet 4', 4, 48000);
    pkg.eight = await packageOf(teacherA.id, 'RLS karnet 8', 8, 90000);
    await updateRow(service, 'lesson_packages', pkg.eight, { valid_days: 60 });
    pkg.retired = await packageOf(teacherA.id, 'RLS pojedyncza', 1, 15000, false);
    pkg.ten = await packageOf(teacherB.id, 'RLS karnet 10', 10, 100000);
    const settings = await service.from('billing_settings').insert({
      teacher_id: teacherA.id,
      billing_start_on: '2026-01-01',
      payment_term_days: 14,
    });
    if (settings.error) throw new Error(`seed billing_settings failed: ${settings.error.message}`);

    const purchase = (
      teacher_id: string,
      package_id: string,
      lesson_count: number,
      amount_cents: number,
      extra: Record<string, unknown>
    ) =>
      seedRow(service, 'package_purchases', {
        teacher_id,
        student_id: studentA1.id,
        payer_id: studentA1.id,
        package_id,
        description: 'RLS karnet',
        lesson_count,
        amount_cents,
        ...extra,
      });
    const paid = await purchase(teacherA.id, pkg.four, 4, 44000, {
      description: 'RLS karnet 4',
      status: 'paid',
      paid_at: '2026-11-01T10:00:00Z',
      payment_method: 'cash',
      due_on: '2026-11-05',
    });
    await purchase(teacherA.id, pkg.eight, 8, 88000, { due_on: '2026-12-20' });
    await purchase(teacherA.id, pkg.four, 4, 44000, { due_on: '2026-12-10' });
    await purchase(teacherA.id, pkg.four, 4, 44000, { status: 'cancelled', due_on: '2026-11-30' });
    await purchase(teacherB.id, pkg.ten, 10, 100000, { due_on: '2026-12-01' });

    await seedRow(service, 'lesson_credit_entries', {
      teacher_id: teacherA.id,
      student_id: studentA1.id,
      delta: 4,
      reason: 'purchase',
      purchase_id: paid,
      created_at: '2026-11-01T10:00:00Z',
    });
    await seedRow(service, 'lesson_credit_entries', {
      teacher_id: teacherB.id,
      student_id: studentA1.id,
      delta: 2,
      reason: 'manual',
      note: 'RLS gratis',
      created_at: '2026-11-02T10:00:00Z',
    });
    // The real balance trigger writes the -1 for a held lesson.
    await updateRow(service, 'lessons', fx.lessonA.id, { status: 'COMPLETED' });
  }, 60_000);

  afterAll(async () => {
    if (parent) await fx.service.auth.admin.deleteUser(parent.userId);
    await fx?.cleanup();
  });

  describe('as teacher A', () => {
    beforeAll(() => actAs(fx.teacherA));

    it('reads the own price list, packages on sale first, then by size', async () => {
      const list = await getLessonPackages(fx.teacherA.id);
      expect(list).toEqual([
        {
          id: pkg.four,
          name: 'RLS karnet 4',
          lessonCount: 4,
          priceCents: 48000,
          validDays: null,
          isActive: true,
        },
        {
          id: pkg.eight,
          name: 'RLS karnet 8',
          lessonCount: 8,
          priceCents: 90000,
          validDays: 60,
          isActive: true,
        },
        {
          id: pkg.retired,
          name: 'RLS pojedyncza',
          lessonCount: 1,
          priceCents: 15000,
          validDays: null,
          isActive: false,
        },
      ]);
    });

    it('reports an account that could not be read instead of showing it as empty', async () => {
      await expect(getStudentAccount('not-an-id', fx.teacherA.id)).resolves.toMatchObject({
        hasLoadError: true,
        hasActivity: false,
      });
    });

    it('reads the own billing settings', async () => {
      await expect(getBillingSettings(fx.teacherA.id)).resolves.toEqual({
        billingStartOn: '2026-01-01',
        paymentTermDays: 14,
        firstLessonPriceCents: null,
        transferInstructions: null,
      });
    });

    it("sees only the own side of a shared student's account", async () => {
      const billing = await getStudentBilling(fx.studentA1.id, fx.teacherA.id);
      expect(billing.hasLoadError).toBe(false);
      expect(billing.balance).toBe(3); // +4 bought, -1 held; B's +2 is not A's
      expect(billing.isCounting).toBe(true);
      expect(billing.purchases.map((p) => p.status)).toEqual([
        'cancelled',
        'pending',
        'pending',
        'paid',
      ]);
      expect(billing.ledger.map((e) => [e.reason, e.delta])).toEqual([
        ['lesson', -1],
        ['purchase', 4],
      ]);
      expect(billing.ledger[0].lessonAt).not.toBeNull();
      expect(billing.ledger[1].purchaseDescription).toBe('RLS karnet 4');
    });

    it('offers the first lesson until it is sold, and again when that sale is withdrawn', async () => {
      const offered = async () =>
        (await getStudentBilling(fx.studentA1.id, fx.teacherA.id)).firstLessonPriceCents;
      const settings = (first_lesson_price_cents: number | null) =>
        fx.service
          .from('billing_settings')
          .update({ first_lesson_price_cents })
          .eq('teacher_id', fx.teacherA.id);
      let saleId: string | null = null;
      try {
        await settings(9950);
        expect(await offered()).toBe(9950);
        saleId = await seedRow(fx.service, 'package_purchases', {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          payer_id: fx.studentA1.id,
          kind: 'first_lesson',
          description: 'RLS pierwsza lekcja',
          lesson_count: 1,
          amount_cents: 9950,
        });
        expect(await offered()).toBeNull();
        await updateRow(fx.service, 'package_purchases', saleId, { status: 'cancelled' });
        expect(await offered()).toBe(9950);
      } finally {
        if (saleId) await fx.service.from('package_purchases').delete().eq('id', saleId);
        await settings(null);
      }
    });

    it("offers only packages on sale, priced at the student's own rate", async () => {
      const { packages } = await getStudentBilling(fx.studentA1.id, fx.teacherA.id);
      expect(packages).toEqual([
        { id: pkg.four, name: 'RLS karnet 4', lessonCount: 4, priceCents: 44000 },
        { id: pkg.eight, name: 'RLS karnet 8', lessonCount: 8, priceCents: 88000 },
      ]);
    });

    it('leaves out "Dane do faktury" where inFakt is not configured', async () => {
      const { buyer } = await getStudentBilling(fx.studentA1.id, fx.teacherA.id);
      expect(buyer).toEqual({
        isInvoicingEnabled: false,
        isParent: false,
        hasBuyer: false,
        firstName: '',
        lastName: '',
      });
    });

    it("asks for the linked parent's details, not the child's", async () => {
      const savedEnv = { ...process.env };
      try {
        Object.assign(process.env, {
          INFAKT_API_KEY: 'fake-key-not-real',
          INFAKT_API_URL: INFAKT_SANDBOX_URL,
        });
        await updateRow(fx.service, 'profiles', parent.id, {
          first_name: 'Ewa',
          last_name: 'Testowa',
        });
        const buyer = async () => (await getStudentBilling(fx.studentA1.id, fx.teacherA.id)).buyer;
        const expected = { isInvoicingEnabled: true, isParent: true, firstName: 'Ewa' };
        expect(await buyer()).toMatchObject({ ...expected, hasBuyer: false });

        // No sale yet: the policy lets the teacher of the child see the parent's row all the same.
        const { error } = await fx.service
          .from('billing_customers')
          .insert({ profile_id: parent.id, infakt_client_id: `rls-${parent.id}` });
        expect(error).toBeNull();
        expect(await buyer()).toMatchObject({ ...expected, hasBuyer: true });
      } finally {
        process.env = savedEnv;
        await fx.service.from('billing_customers').delete().eq('profile_id', parent.id);
      }
    });

    it('has no invoice details for a student it cannot see', async () => {
      const savedEnv = { ...process.env };
      try {
        Object.assign(process.env, {
          INFAKT_API_KEY: 'fake-key-not-real',
          INFAKT_API_URL: INFAKT_SANDBOX_URL,
        });
        const { buyer } = await getStudentBilling(randomUUID(), fx.teacherA.id);
        expect(buyer).toMatchObject({ isParent: false, hasBuyer: false, firstName: '' });
      } finally {
        process.env = savedEnv;
      }
    });

    it('reads the invoice details state once inFakt is configured', async () => {
      // Only the configuration is read: nothing is sent to inFakt.
      const savedEnv = { ...process.env };
      const { data: names } = await fx.service
        .from('profiles')
        .select('first_name, last_name')
        .eq('id', fx.studentA1.id)
        .single();
      const infaktClientId = String(800_000 + Math.floor(Math.random() * 99_999));
      Object.assign(process.env, {
        INFAKT_API_KEY: 'fake-key-not-real',
        INFAKT_API_URL: INFAKT_SANDBOX_URL,
        INFAKT_DOCUMENT_KIND: 'vat',
        INFAKT_VAT_RATE: '23',
      });
      try {
        await updateRow(fx.service, 'profiles', fx.studentA1.id, {
          parent_id: null,
          first_name: null,
          last_name: null,
        });
        expect((await getStudentBilling(fx.studentA1.id, fx.teacherA.id)).buyer).toEqual({
          isInvoicingEnabled: true,
          isParent: false,
          hasBuyer: false,
          firstName: '',
          lastName: '',
        });

        await updateRow(fx.service, 'profiles', fx.studentA1.id, {
          first_name: 'Jan',
          last_name: 'Testowy',
        });
        const { error } = await fx.service
          .from('billing_customers')
          .insert({ profile_id: fx.studentA1.id, infakt_client_id: infaktClientId });
        if (error) throw new Error(`seed billing_customers failed: ${error.message}`);
        expect((await getStudentBilling(fx.studentA1.id, fx.teacherA.id)).buyer).toEqual({
          isInvoicingEnabled: true,
          isParent: false,
          hasBuyer: true,
          firstName: 'Jan',
          lastName: 'Testowy',
        });
      } finally {
        process.env = savedEnv;
        await fx.service.from('billing_customers').delete().eq('profile_id', fx.studentA1.id);
        await updateRow(fx.service, 'profiles', fx.studentA1.id, {
          ...names,
          parent_id: parent.id,
        });
      }
    });
  });

  describe('as teacher B', () => {
    beforeAll(() => actAs(fx.teacherB));

    it("cannot read teacher A's price list or settings", async () => {
      await expect(getLessonPackages(fx.teacherA.id)).resolves.toEqual([]);
      await expect(getBillingSettings(fx.teacherA.id)).resolves.toEqual({
        billingStartOn: null,
        paymentTermDays: 7,
        firstLessonPriceCents: null,
        transferInstructions: null,
      });
    });

    it('gets the defaults while it has never saved settings, and does not count yet', async () => {
      const billing = await getStudentBilling(fx.studentA1.id, fx.teacherB.id);
      expect(billing.isCounting).toBe(false);
      expect(billing.balance).toBe(2);
      expect(billing.purchases).toHaveLength(1);
      expect(billing.packages).toEqual([
        { id: pkg.ten, name: 'RLS karnet 10', lessonCount: 10, priceCents: 110000 },
      ]);
    });
  });

  describe('as the student', () => {
    beforeAll(() => actAs(fx.studentA1));

    it('has a separate account with each teacher: balance, sales and price list', async () => {
      const { accounts } = await getFamilyBilling(fx.studentA1.id);
      const of = (teacherId: string) => accounts.find((a) => a.teacherId === teacherId);
      expect(accounts).toHaveLength(2);
      expect(accounts.every((a) => a.teacherName)).toBe(true);
      expect(of(fx.teacherA.id)).toMatchObject({ balance: 3, lessonRate: 110 });
      expect(of(fx.teacherA.id)?.purchases).toHaveLength(4);
      expect(of(fx.teacherA.id)?.priceList.map((p) => [p.lessonCount, p.priceCents])).toEqual([
        [4, 44000],
        [8, 88000],
      ]);
      expect(of(fx.teacherB.id)).toMatchObject({ balance: 2 });
      expect(of(fx.teacherB.id)?.purchases).toHaveLength(1);
      expect(of(fx.teacherB.id)?.priceList.map((p) => p.priceCents)).toEqual([110000]);
    });

    it('gets the transfer details of a teacher only while that teacher waits for a payment', async () => {
      const details = async () =>
        Object.fromEntries(
          (await getFamilyBilling(fx.studentA1.id)).accounts.map((a) => [
            a.teacherId,
            a.transferInstructions,
          ])
        );
      const pendingWithA = () =>
        fx.service
          .from('package_purchases')
          .select('id')
          .eq('teacher_id', fx.teacherA.id)
          .eq('student_id', fx.studentA1.id)
          .eq('status', 'pending');
      const settings = (transfer_instructions: string | null) =>
        fx.service
          .from('billing_settings')
          .update({ transfer_instructions })
          .eq('teacher_id', fx.teacherA.id);
      const ids = ((await pendingWithA()).data ?? []).map((row) => row.id);
      try {
        await settings('Konto RLS 11 2222');
        expect(await details()).toEqual({
          [fx.teacherA.id]: 'Konto RLS 11 2222',
          [fx.teacherB.id]: null,
        });
        // The rest of the settings row stays the teacher's own.
        await expect(getBillingSettings(fx.teacherA.id)).resolves.toMatchObject({
          transferInstructions: null,
        });
        await actAs(fx.studentB1);
        await expect(getFamilyBilling(fx.studentA1.id)).resolves.toEqual({ accounts: [] });
        await actAs(parent);
        expect((await details())[fx.teacherA.id]).toBe('Konto RLS 11 2222');
        // Called directly: only the family gets the text, not even its author, and never a visitor.
        const direct = async (client: typeof fx.service) =>
          (await client.rpc('transfer_instructions_for', { p_student_id: fx.studentA1.id })).data;
        expect(await direct(fx.studentA1.client)).toEqual([
          { teacher_id: fx.teacherA.id, instructions: 'Konto RLS 11 2222' },
        ]);
        expect(await direct(fx.studentB1.client)).toEqual([]);
        expect(await direct(fx.teacherA.client)).toEqual([]);
        expect(await direct(fx.teacherB.client)).toEqual([]);
        actAsAnonymous();
        expect(await direct(await createClient())).toBeNull();
        await actAs(fx.studentA1);
        await fx.service.from('package_purchases').update({ status: 'cancelled' }).in('id', ids);
        expect((await details())[fx.teacherA.id]).toBeNull();
      } finally {
        await actAs(fx.studentA1);
        await fx.service.from('package_purchases').update({ status: 'pending' }).in('id', ids);
        await settings(null);
      }
    });

    it("keeps one teacher's name when the other has none", async () => {
      const { data } = await fx.service
        .from('profiles')
        .select('full_name, first_name, last_name')
        .eq('id', fx.teacherB.id)
        .single();
      try {
        await updateRow(fx.service, 'profiles', fx.teacherB.id, {
          full_name: null,
          first_name: null,
          last_name: null,
        });
        const { accounts } = await getFamilyBilling(fx.studentA1.id);
        const nameOf = (id: string) => accounts.find((a) => a.teacherId === id)?.teacherName;
        expect(nameOf(fx.teacherA.id)).toBeTruthy();
        expect(nameOf(fx.teacherB.id)).toBeFalsy();
      } finally {
        await updateRow(fx.service, 'profiles', fx.teacherB.id, data ?? {});
      }
    });

    it('sums up the unpaid packages for the home card, with the lowest balance', async () => {
      await expect(getBillingSummary(fx.studentA1.id)).resolves.toEqual({
        balance: 2,
        openCount: 3,
        openAmountCents: 232000,
        nextDueOn: '2026-12-01',
      });
    });
  });

  describe('as the parent of both children', () => {
    beforeAll(() => actAs(parent));

    it("sees the child's account as the child does", async () => {
      const { accounts } = await getFamilyBilling(fx.studentA1.id);
      expect(accounts.map((a) => a.balance).sort()).toEqual([2, 3]);
      expect(accounts.flatMap((a) => a.purchases)).toHaveLength(5);
      expect(accounts.every((a) => a.teacherName)).toBe(true);
    });

    it("shows one child only that child's teachers, though it may read both lists", async () => {
      const { accounts } = await getFamilyBilling(fx.studentB1.id);
      expect(accounts.map((a) => a.teacherId)).toEqual([fx.teacherB.id]);
      expect(accounts[0].priceList).toEqual([
        {
          id: pkg.ten,
          name: 'RLS karnet 10',
          lessonCount: 10,
          priceCents: 100000,
          validDays: null,
        },
      ]);
      await expect(getBillingSummary(fx.studentB1.id)).resolves.toBeNull();
    });
  });

  describe('as another student', () => {
    beforeAll(() => actAs(fx.studentB1));

    it("sees nothing of A1's account or teachers", async () => {
      await expect(getFamilyBilling(fx.studentA1.id)).resolves.toEqual({ accounts: [] });
    });
  });
});
