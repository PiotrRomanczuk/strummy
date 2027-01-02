/**
 * Edge cases of the lesson balance that `lesson-credit-trigger.rls.test.ts`
 * does not reach: lessons inserted already held, moved between students or
 * teachers, hard-deleted, several at once — and the ledger's own CHECK and
 * unique constraints, which are the last line before a wrong balance.
 *
 * The balance is money: a lesson charged to the wrong student, or charged
 * twice, is a wrong invoice.
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const START = '2026-11-01';
const HELD_AT = '2026-11-20T10:00:00Z';

describeIfRls('lesson credit ledger edges', () => {
  let fx: TwoTeacherFixture;
  const extraLessons: string[] = [];

  const balanceOf = async (studentId: string) => {
    const { data, error } = await fx.service
      .from('lesson_credit_entries')
      .select('delta')
      .eq('student_id', studentId);
    if (error) throw new Error(error.message);
    return (data ?? []).reduce((sum, row) => sum + row.delta, 0);
  };

  const patchLesson = async (id: string, patch: Record<string, unknown>) => {
    const { error } = await fx.service.from('lessons').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
  };

  const addLesson = async (values: Record<string, unknown>) => {
    const { data, error } = await fx.service
      .from('lessons')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS credit edge',
        scheduled_at: HELD_AT,
        ...values,
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`insert lesson failed: ${error?.message}`);
    extraLessons.push(data.id);
    return data.id as string;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('billing_settings')
      .upsert({ teacher_id: fx.teacherA.id, billing_start_on: START });
    if (error) throw new Error(error.message);
  }, 30_000);

  afterAll(async () => {
    if (extraLessons.length > 0) await fx?.service.from('lessons').delete().in('id', extraLessons);
    await fx?.cleanup();
  });

  // Each test starts from an empty ledger and only the fixture lesson: the rows
  // a test adds (extra lessons, purchases, manual entries) are all this
  // fixture's own, so they are removed by id / by the fixture's students.
  afterEach(async () => {
    if (extraLessons.length > 0) {
      await fx.service.from('lessons').delete().in('id', extraLessons);
      extraLessons.length = 0;
    }
    const students = [fx.studentA1.id, fx.studentB1.id];
    await fx.service.from('lesson_credit_entries').delete().in('student_id', students);
    await fx.service.from('package_purchases').delete().in('student_id', students);
  });

  beforeEach(async () => {
    await patchLesson(fx.lessonA.id, {
      status: 'SCHEDULED',
      deleted_at: null,
      scheduled_at: HELD_AT,
      student_id: fx.studentA1.id,
      teacher_id: fx.teacherA.id,
    });
  });

  describe('the sync trigger', () => {
    it('charges a lesson that is created already held', async () => {
      await addLesson({ status: 'COMPLETED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('charges every held lesson once and gives back only the one that is undone', async () => {
      const first = await addLesson({ status: 'COMPLETED' });
      await addLesson({ status: 'COMPLETED', scheduled_at: '2026-11-21T10:00:00Z' });
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-3);

      await patchLesson(first, { status: 'CANCELLED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-2);
    });

    it('charges a cancelled lesson only when the absence is counted', async () => {
      const missed = { status: 'CANCELLED', absence_billable: true };
      await patchLesson(fx.lessonA.id, { status: 'CANCELLED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
      await patchLesson(fx.lessonA.id, missed);
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
      await patchLesson(fx.lessonA.id, { absence_billable: false });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
      await addLesson(missed);
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('forgets the counted absence when the lesson is no longer cancelled', async () => {
      await patchLesson(fx.lessonA.id, { status: 'CANCELLED', absence_billable: true });
      await patchLesson(fx.lessonA.id, { status: 'SCHEDULED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
      await patchLesson(fx.lessonA.id, { status: 'CANCELLED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
    });

    it('keeps the counted absence when the billing start moves', async () => {
      await patchLesson(fx.lessonA.id, { status: 'CANCELLED', absence_billable: true });
      const rebuild = () =>
        fx.service.rpc('rebuild_lesson_credit_entries', { p_teacher_id: fx.teacherA.id });
      expect((await rebuild()).error).toBeNull();
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
      await fx.service.from('lesson_credit_entries').delete().eq('lesson_id', fx.lessonA.id);
      expect((await rebuild()).error).toBeNull();
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('neither a teacher nor the student counts an absence (the admin does)', async () => {
      const count = (client: typeof fx.service) =>
        client
          .from('lessons')
          .update({ status: 'CANCELLED', absence_billable: true })
          .eq('id', fx.lessonA.id)
          .select('id');
      expect((await count(fx.teacherB.client)).data ?? []).toEqual([]);
      expect((await count(fx.studentA1.client)).data ?? []).toEqual([]);
      expect((await count(fx.teacherA.client)).error?.code).toBe('42501');
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
    });

    it('moves the charge when the lesson is reassigned to another student', async () => {
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);

      await patchLesson(fx.lessonA.id, { student_id: fx.studentB1.id });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
      expect(await balanceOf(fx.studentB1.id)).toBe(-1);
    });

    it('stops charging when the lesson moves to a teacher with no start date', async () => {
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);

      await patchLesson(fx.lessonA.id, { teacher_id: fx.teacherB.id });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
    });

    it('a held lesson cannot lose its student, and keeps its charge', async () => {
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      const { error } = await fx.service
        .from('lessons')
        .update({ student_id: null })
        .eq('id', fx.lessonA.id);
      expect(error?.code).toBe('23502');
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('removes the charge when the lesson row is hard-deleted', async () => {
      const id = await addLesson({ status: 'COMPLETED' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
      const { error } = await fx.service.from('lessons').delete().eq('id', id);
      expect(error).toBeNull();
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
    });

    it('the day the billing starts is charged, the day before is not (Warsaw midnight)', async () => {
      await patchLesson(fx.lessonA.id, {
        status: 'COMPLETED',
        scheduled_at: '2026-10-31T22:59:59Z',
      });
      expect(await balanceOf(fx.studentA1.id)).toBe(0);
      await patchLesson(fx.lessonA.id, { scheduled_at: '2026-10-31T23:00:00Z' });
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('a purchase, a manual correction and held lessons add up to one balance', async () => {
      const purchase = await fx.service
        .from('package_purchases')
        .insert({
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          description: 'RLS karnet',
          lesson_count: 4,
          amount_cents: 48000,
          status: 'paid',
          paid_at: new Date().toISOString(),
        })
        .select('id')
        .single();
      if (purchase.error || !purchase.data) throw new Error(purchase.error?.message);
      const entries = await fx.service.from('lesson_credit_entries').insert([
        {
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          delta: 4,
          reason: 'purchase',
          purchase_id: purchase.data.id,
        },
        { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id, delta: 1, reason: 'manual' },
        { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id, delta: -2, reason: 'refund' },
      ]);
      expect(entries.error).toBeNull();
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      await addLesson({ status: 'COMPLETED', scheduled_at: '2026-11-21T10:00:00Z' });

      expect(await balanceOf(fx.studentA1.id)).toBe(4 + 1 - 2 - 2);
    });
  });

  describe('ledger constraints', () => {
    const entry = (patch: Record<string, unknown>) =>
      fx.service
        .from('lesson_credit_entries')
        .insert({
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          delta: 1,
          reason: 'manual',
          ...patch,
        })
        .select('id');

    it('refuses a zero entry', async () => {
      expect((await entry({ delta: 0 })).error?.code).toBe('23514');
    });

    it('refuses an unknown reason', async () => {
      expect((await entry({ reason: 'gift' })).error?.code).toBe('23514');
    });

    it('refuses a purchase entry with no purchase and a lesson entry with no lesson', async () => {
      expect((await entry({ reason: 'purchase' })).error?.code).toBe('23514');
      expect((await entry({ reason: 'lesson', delta: -1 })).error?.code).toBe('23514');
    });

    it('refuses a second charge for the same lesson', async () => {
      await patchLesson(fx.lessonA.id, { status: 'COMPLETED' });
      const duplicate = await entry({ reason: 'lesson', delta: -1, lesson_id: fx.lessonA.id });
      expect(duplicate.error?.code).toBe('23505');
      expect(await balanceOf(fx.studentA1.id)).toBe(-1);
    });

    it('refuses an entry for a student that does not exist', async () => {
      const missing = await entry({ student_id: '00000000-0000-4000-8000-000000000000' });
      expect(missing.error?.code).toBe('23503');
    });
  });

  describe('purchase constraints', () => {
    const purchase = (patch: Record<string, unknown>) =>
      fx.service
        .from('package_purchases')
        .insert({
          teacher_id: fx.teacherA.id,
          student_id: fx.studentA1.id,
          description: 'RLS karnet',
          lesson_count: 4,
          amount_cents: 48000,
          ...patch,
        })
        .select('id');

    /** A complete refund; each row that uses it takes one part away. */
    const refund = {
      status: 'refunded',
      paid_at: '2026-11-20T10:00:00Z',
      refunded_at: '2026-11-21T10:00:00Z',
      refunded_cents: 48000,
    };

    it.each([
      ['a negative amount', 'amount_cents', { amount_cents: -1 }],
      ['zero lessons', 'lesson_count', { lesson_count: 0 }],
      ['101 lessons', 'lesson_count', { lesson_count: 101 }],
      ['a currency other than PLN', 'currency', { currency: 'EUR' }],
      ['an unknown status', 'status', { status: 'bogus' }],
      ['an unknown payment method', 'payment_method', { payment_method: 'bitcoin' }],
      ['an unknown invoice status', 'invoice_status', { invoice_status: 'sent' }],
      ['paid without a payment time', 'paid_at', { status: 'paid' }],
      ['a payment time on an unpaid sale', 'paid_at', { paid_at: '2026-11-20T10:00:00Z' }],
      ['refunded without a payment time', 'paid_at', { ...refund, paid_at: null }],
      ['refunded without a refund time', 'refund', { ...refund, refunded_at: null }],
      ['refunded without the amount given back', 'refund', { ...refund, refunded_cents: null }],
    ])('refuses %s', async (_case, check, patch) => {
      const { error } = await purchase(patch);
      expect(error?.code).toBe('23514');
      // Named, so a row refused by another check does not pass for this one.
      expect(error?.message).toContain(`"package_purchases_${check}_check"`);
    });

    it('accepts a free package (0 zł) — a gift is a valid sale', async () => {
      const result = await purchase({ amount_cents: 0 });
      expect(result.error).toBeNull();
    });

    it('accepts a complete refund', async () => {
      expect((await purchase(refund)).error).toBeNull();
    });

    it('refuses two sales that claim the same inFakt invoice', async () => {
      const invoiceId = `rls-${Date.now()}`;
      expect((await purchase({ infakt_invoice_id: invoiceId })).error).toBeNull();
      expect((await purchase({ infakt_invoice_id: invoiceId })).error?.code).toBe('23505');
    });
  });
});
