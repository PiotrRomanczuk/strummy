/**
 * Which billing notices are queued, for whom and once, on the real database:
 * the producer, the sale it is about and the check before a mail goes out.
 *
 * The job runs on a day in 2035, so it finds only this suite's sales on the
 * shared dev stack, and no real drain picks up what it queues.
 */
import '@/tests/helpers/no-log-persist';
import {
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import type { AdminClient } from './billing-notice';
import { queueBillingNotices } from './billing-notices';
import { outdatedReminderReason } from './outdated-reminder';

const NOW = new Date('2035-06-14T06:10:00Z');
const YESTERDAY = '2035-06-13T15:00:00Z';
const LONG_AGO = '2035-05-01T10:00:00Z';

const REFUNDED = { status: 'refunded', refunded_at: YESTERDAY, refunded_cents: 48000 };

type Row = Record<string, unknown>;

describeIfRls('billing notices on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: AdminClient;
  let parent: Awaited<ReturnType<typeof createRlsUser>>;

  const sale = (values: Row = {}) =>
    seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      payer_id: fx.studentA1.id,
      description: 'RLS karnet 4',
      lesson_count: 4,
      amount_cents: 48000,
      due_on: '2035-06-21',
      created_at: YESTERDAY,
      invoice_status: 'skipped',
      ...values,
    });

  /** Runs the job once and returns what it queued about one sale. */
  const run = async (purchaseId: string, now = NOW) => {
    await queueBillingNotices(admin, now);
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('notification_type, recipient_profile_id, template_data')
      .match({ entity_type: 'package_purchase', entity_id: purchaseId });
    expect(error).toBeNull();
    return (data ?? []) as {
      notification_type: string;
      recipient_profile_id: string;
      template_data: Row;
    }[];
  };

  const heldLesson = (scheduled_at = YESTERDAY) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS billing notice',
      status: 'COMPLETED',
      scheduled_at,
    });

  const paidPackage = async (lesson_count: number, values: Row = {}) => {
    const id = await sale({
      lesson_count,
      status: 'paid',
      paid_at: LONG_AGO,
      payment_method: 'transfer',
      ...values,
    });
    await seedRow(fx.service, 'lesson_credit_entries', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      delta: lesson_count,
      reason: 'purchase',
      purchase_id: id,
    });
    return id;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = fx.service as AdminClient;
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    parent = await createRlsUser(fx.service, 'student', `notice-parent-${tag}`, {
      is_student: false,
      is_parent: true,
      locale: 'pl',
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { locale: 'pl' });
    // The fixture's lesson is today's; these tests live in 2035, where it would be the first one.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { status: 'CANCELLED' });
    // Keyed by the teacher: there is no `id` for seedRow to return.
    const settings = await fx.service.from('billing_settings').insert({
      teacher_id: fx.teacherA.id,
      billing_start_on: '2035-06-01',
      transfer_instructions: 'Konto: 11 2222',
    });
    if (settings.error) throw new Error(`seed billing_settings: ${settings.error.message}`);
  }, 60_000);

  afterEach(async () => {
    const mine = { teacher_id: fx.teacherA.id };
    await fx.service.from('lessons').delete().match(mine).eq('title', 'RLS billing notice');
    await fx.service.from('package_purchases').delete().match(mine);
    await fx.service.from('lesson_credit_entries').delete().match(mine);
    for (const id of [fx.studentA1.id, fx.teacherA.id, parent.id]) {
      await fx.service.from('notification_queue').delete().match({ recipient_profile_id: id });
    }
  });
  afterAll(async () => {
    if (parent) await fx.service.auth.admin.deleteUser(parent.userId);
    await fx?.cleanup();
  });

  it('gives a new student the time of the first lesson, in Warsaw time', async () => {
    const lesson = (scheduled_at: string) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS billing notice',
        scheduled_at,
      });
    await lesson('2035-06-27T14:00:00Z');
    await lesson('2035-06-20T14:00:00Z');
    const [first] = await run(await sale({ kind: 'first_lesson', lesson_count: 1 }));
    expect(first.template_data.lessonAt).toBe('środa, 20 czerwca 2035, 16:00');
    const [pack] = await run(await sale());
    expect(pack.template_data).not.toHaveProperty('lessonAt');
  });

  it.each([
    ['held', 'COMPLETED'],
    ['over and not marked yet', 'SCHEDULED'],
  ])('gives no time when the first lesson is %s: the next one is another', async (_, status) => {
    const lesson = (scheduled_at: string, values = {}) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS billing notice',
        scheduled_at,
        ...values,
      });
    await lesson(YESTERDAY, { status });
    await lesson('2035-06-20T14:00:00Z');
    const [first] = await run(await sale({ kind: 'first_lesson', lesson_count: 1 }));
    expect(first.notification_type).toBe('payment_requested');
    expect(first.template_data).not.toHaveProperty('lessonAt');
  });

  it('asks the payer once, with everything needed to pay', async () => {
    const id = await sale({ payment_url: 'https://pay.example.test/x' });
    await run(id);
    const [notice, ...more] = await run(id);
    expect(more).toEqual([]);
    expect(notice).toMatchObject({
      notification_type: 'payment_requested',
      recipient_profile_id: fx.studentA1.id,
      template_data: {
        itemName: 'RLS karnet 4',
        dueDate: '21.06.2035',
        paymentUrl: 'https://pay.example.test/x',
        transferInstructions: 'Konto: 11 2222',
      },
    });
    expect(String(notice.template_data.amount)).toMatch(/^480,00\szł$/);
    expect(notice.template_data).not.toHaveProperty('guardianFor');
  });

  it('asks the parent who pays, and names the child', async () => {
    const [notice] = await run(await sale({ payer_id: parent.id }));
    expect(notice.recipient_profile_id).toBe(parent.id);
    expect(notice.template_data).toMatchObject({ studentId: fx.studentA1.id });
    expect(notice.template_data.guardianFor).toBeTruthy();
  });

  it('reminds once after the payment date, not weeks later', async () => {
    const late = await sale({ created_at: LONG_AGO, due_on: '2035-06-13' });
    const old = await sale({ created_at: LONG_AGO, due_on: '2035-05-08' });
    expect(await run(late)).toMatchObject([{ notification_type: 'payment_reminder' }]);
    expect(await run(old)).toEqual([]);
    expect(await run(late)).toHaveLength(1);
  });

  it('tells the teacher about a payment from inFakt, not about one they recorded', async () => {
    const paid = { status: 'paid', paid_at: YESTERDAY, updated_at: YESTERDAY };
    const infakt = await sale({ ...paid, payment_method: 'infakt' });
    const cash = await sale({ ...paid, payment_method: 'transfer' });
    expect(await run(infakt)).toMatchObject([
      { notification_type: 'payment_received', recipient_profile_id: fx.teacherA.id },
    ]);
    expect(await run(cash)).toEqual([]);
  });

  it('says nothing about a withdrawn or free sale, or to a payer without an address', async () => {
    const withdrawn = await sale({ status: 'cancelled' });
    const free = await sale({ amount_cents: 0 });
    expect(await run(withdrawn)).toEqual([]);
    expect(await run(free)).toEqual([]);

    // Added without an e-mail: the profile holds only a placeholder address.
    const noAddress = await seedRow(fx.service, 'profiles', {
      full_name: 'RLS payer without an address',
      email: `shadow_${crypto.randomUUID()}@placeholder.com`,
      is_parent: true,
      is_shadow: true,
    });
    const unreachable = await sale({ payer_id: noAddress });
    try {
      expect(await run(unreachable)).toEqual([]);
    } finally {
      await fx.service.from('package_purchases').delete().eq('id', unreachable);
      await fx.service.from('profiles').delete().eq('id', noAddress);
    }
  });

  it('a request that waited is dropped once the sale is paid', async () => {
    const id = await sale();
    const request = { notification_type: 'payment_requested', entity_id: id };
    expect(await outdatedReminderReason(admin, request)).toBeNull();
    await updateRow(fx.service, 'package_purchases', id, {
      status: 'paid',
      paid_at: YESTERDAY,
      payment_method: 'transfer',
    });
    expect(await outdatedReminderReason(admin, request)).toContain('no longer open');
  });

  describe('lessons running out', () => {
    it('tells the student when one lesson is left, once per package', async () => {
      const id = await paidPackage(2);
      expect(await run(id)).toEqual([]);
      await heldLesson();
      expect(await run(id)).toMatchObject([
        {
          notification_type: 'credits_low',
          recipient_profile_id: fx.studentA1.id,
          template_data: { lessonsLeft: 1 },
        },
      ]);
      await heldLesson('2035-06-13T17:00:00Z');
      expect(await run(id)).toHaveLength(1);
    });

    it('says none are left, not a negative number, when more lessons were held than paid', async () => {
      const id = await paidPackage(1);
      await heldLesson();
      await heldLesson('2035-06-13T17:00:00Z');
      expect(await run(id)).toMatchObject([{ template_data: { lessonsLeft: 0 } }]);
    });

    it('is quiet with lessons to spare, and when the last lesson was long ago', async () => {
      const spare = await paidPackage(4);
      await heldLesson();
      expect(await run(spare)).toEqual([]);
      await fx.service
        .from('lessons')
        .delete()
        .match({ teacher_id: fx.teacherA.id, title: 'RLS billing notice' });
      const used = await paidPackage(1);
      await heldLesson('2035-06-02T15:00:00Z');
      expect(await run(used)).toEqual([]);
    });

    it('is quiet after the first lesson, and while the next package waits for payment', async () => {
      const first = await paidPackage(1, { kind: 'first_lesson' });
      await heldLesson();
      expect(await run(first)).toEqual([]);

      const used = await paidPackage(1, { created_at: '2035-06-13T16:00:00Z' });
      await heldLesson('2035-06-13T17:00:00Z');
      await sale({ created_at: LONG_AGO });
      expect(await run(used)).toEqual([]);
    });
  });

  describe('a package near its last day', () => {
    const paidIn = (expires_on: string, values: Row = {}) =>
      paidPackage(4, { expires_on, ...values });
    const on = (day: string) => new Date(`${day}T06:10:00Z`);

    it('is told two weeks before and three days before, once each', async () => {
      const id = await paidIn('2035-06-28');
      await heldLesson('2035-06-02T15:00:00Z');
      expect(await run(id, on('2035-06-13'))).toEqual([]);
      const [first, ...more] = await run(id, NOW);
      expect(more).toEqual([]);
      expect(first).toMatchObject({
        notification_type: 'package_expiring',
        recipient_profile_id: fx.studentA1.id,
        template_data: { itemName: 'RLS karnet 4', lastDay: '28.06.2035', lessonsLeft: 3 },
      });
      // The queue keeps one waiting row per sale: the first mail has gone out by then.
      await fx.service.from('notification_queue').update({ status: 'sent' }).eq('entity_id', id);
      expect(await run(id, on('2035-06-24'))).toHaveLength(1);
      expect(await run(id, on('2035-06-25'))).toHaveLength(2);
      expect(await run(id, on('2035-06-26'))).toHaveLength(2);
      expect(await run(id, on('2035-06-29'))).toHaveLength(2);
    });

    it('is told again when the teacher moves the last day', async () => {
      const id = await paidIn('2035-06-28');
      await run(id);
      await fx.service.from('notification_queue').update({ status: 'sent' }).eq('entity_id', id);
      await updateRow(fx.service, 'package_purchases', id, { expires_on: '2035-07-20' });
      expect(await run(id)).toHaveLength(1);
      expect(await run(id, on('2035-07-10'))).toHaveLength(2);
    });

    it('counts only the lessons of that package, and is quiet when none are left', async () => {
      const soon = await paidIn('2035-06-28', { lesson_count: 4 });
      const later = await paidPackage(8);
      expect(await run(soon)).toMatchObject([{ template_data: { lessonsLeft: 4 } }]);
      expect(await run(later)).toEqual([]);

      const used = await paidIn('2035-06-27');
      for (const hour of [10, 11, 12, 13, 14, 15, 16, 17]) {
        await heldLesson(`2035-06-03T${hour}:00:00Z`);
      }
      expect(await run(used)).toEqual([]);
    });

    it('a short package is told only three days before, an unpaid or returned one never', async () => {
      const short = await paidIn('2035-06-24', { paid_at: '2035-06-12T10:00:00Z' });
      expect(await run(short)).toEqual([]);
      expect(await run(short, on('2035-06-21'))).toHaveLength(1);
      const returned = await paidIn('2035-06-16', REFUNDED);
      expect(await run(returned)).toEqual([]);
    });

    it('a notice that waited is dropped once the package is returned', async () => {
      const id = await paidIn('2035-06-28');
      const notice = { notification_type: 'package_expiring', entity_id: id };
      expect(await outdatedReminderReason(admin, notice)).toBeNull();
      await updateRow(fx.service, 'package_purchases', id, REFUNDED);
      expect(await outdatedReminderReason(admin, notice)).toContain('no longer open');
    });
  });
});
