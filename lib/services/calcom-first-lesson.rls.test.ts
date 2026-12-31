/**
 * From a Cal.com booking to a paid first lesson, on the real dev stack: the
 * booking of a new student issues exactly one unpaid first lesson, paying it
 * and holding the lesson leaves the balance at 0, and calling the booking off
 * before the payment withdraws it (OpenProject #2706). The invitation that a
 * paid first lesson sends (#2708) is replaced by a fake: a real one makes an account.
 */
import { warsawToday } from '@/lib/services/billing/billing-dates';
import { offerFirstLesson } from '@/lib/services/billing/first-lesson-offer';
import { settlePurchase } from '@/lib/services/billing/invoice-settle';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { createAdminClient } from '@/lib/supabase/admin';

import { processCalcomBookingPayload, type CalcomBookingPayload } from './calcom';
import { cancelCalcomBooking, rescheduleCalcomBooking } from './calcom-booking-changes';

const TAG = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const DAY = 86_400_000;

describeIfRls('first lesson after a Cal.com booking', () => {
  let fx: TwoTeacherFixture;
  let invites: jest.SpyInstance;
  const previousTeacher = process.env.CALCOM_TEACHER_PROFILE_ID;
  const students = new Set<string>();
  let count = 0;

  const bookingFor = (email: string, extra: Partial<CalcomBookingPayload> = {}) => {
    count += 1;
    const start = new Date(Date.now() + 7 * DAY + count * 2 * 3_600_000);
    return {
      triggerEvent: 'BOOKING_CREATED',
      uid: `rls-${TAG}-${count}`,
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 3_600_000).toISOString(),
      attendees: [{ name: 'RLS Nowy Uczeń', email }],
      ...extra,
    };
  };
  const newEmail = () => `rls-first-${TAG}-${(count += 1)}@example.com`;
  const book = async (payload: CalcomBookingPayload) => {
    const result = await processCalcomBookingPayload(payload);
    if (result.action !== 'created') throw new Error(`booking ${result.action}`);
    students.add(result.studentId);
    return result;
  };
  const salesOf = async (studentId: string) => {
    const { data } = await fx.service
      .from('package_purchases')
      .select(
        'id, teacher_id, payer_id, kind, status, lesson_count, amount_cents, due_on, created_by'
      )
      .eq('student_id', studentId)
      .order('created_at');
    return data ?? [];
  };
  const setPrice = async (cents: number | null) => {
    const { error } = await fx.service
      .from('billing_settings')
      .upsert({ teacher_id: fx.teacherA.id, first_lesson_price_cents: cents });
    if (error) throw new Error(error.message);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    process.env.CALCOM_TEACHER_PROFILE_ID = fx.teacherA.id;
    invites = jest
      .spyOn(Object.getPrototypeOf(fx.service.auth.admin), 'inviteUserByEmail')
      .mockResolvedValue({ data: { user: null }, error: null });
  }, 60_000);
  beforeEach(() => setPrice(8000));

  afterAll(async () => {
    invites?.mockRestore();
    if (previousTeacher === undefined) delete process.env.CALCOM_TEACHER_PROFILE_ID;
    else process.env.CALCOM_TEACHER_PROFILE_ID = previousTeacher;
    if (!fx) return;
    const ids = [...students].filter((id) => id !== fx.studentA1.id);
    const parents = await fx.service.from('profiles').select('parent_id').in('id', ids);
    const all = [...ids, ...(parents.data ?? []).flatMap((row) => row.parent_id ?? [])];
    for (const table of ['package_purchases', 'lessons'] as const) {
      const { error } = await fx.service.from(table).delete().in('student_id', ids);
      if (error) throw new Error(error.message);
    }
    const { error } = await fx.service.from('profiles').delete().in('id', all);
    if (error) throw new Error(error.message);
    await fx.cleanup();
  });

  it('issues one unpaid first lesson, and the paid and held lesson leaves 0', async () => {
    // Sooner than the 7-day payment term.
    const payload = bookingFor(newEmail(), {
      startTime: new Date(Date.now() + 2 * DAY).toISOString(),
      endTime: undefined,
    });
    const { studentId, lessonId } = await book(payload);
    // Cal.com repeats a webhook it got no answer to.
    await book(payload);

    const sales = await salesOf(studentId);
    expect(sales).toEqual([
      {
        id: expect.any(String),
        teacher_id: fx.teacherA.id,
        payer_id: studentId,
        kind: 'first_lesson',
        status: 'pending',
        lesson_count: 1,
        amount_cents: 8000,
        due_on: warsawToday(new Date(payload.startTime)),
        created_by: null,
      },
    ]);

    const settled = await settlePurchase(createAdminClient(), {
      purchaseId: sales[0].id,
      method: 'transfer',
      paidAt: new Date().toISOString(),
      actorId: fx.teacherA.id,
      teacherId: fx.teacherA.id,
    });
    expect(settled).not.toHaveProperty('error');
    expect(invites.mock.calls.map(([to]) => to)).toEqual([payload.attendees[0].email]);
    const held = await fx.service
      .from('lessons')
      .update({ status: 'COMPLETED', scheduled_at: new Date().toISOString() })
      .eq('id', lessonId);
    expect(held.error).toBeNull();

    const { data: entries } = await fx.service
      .from('lesson_credit_entries')
      .select('delta')
      .eq('student_id', studentId);
    expect((entries ?? []).map((row) => row.delta).sort()).toEqual([-1, 1]);
  });

  it('issues nothing without a price, for a child, or for a student who already had a lesson', async () => {
    await setPrice(null);
    const unpriced = await book(bookingFor(newEmail()));
    expect(await salesOf(unpriced.studentId)).toEqual([]);

    await setPrice(8000);
    const child = await book(
      bookingFor(newEmail(), {
        responses: {
          student_or_child: { value: 'Swoje dziecko' },
          child_name: { value: 'RLS Dziecko' },
        },
      })
    );
    expect(await salesOf(child.studentId)).toEqual([]);

    // The unpriced student books a second time, now with a price set.
    const { data: known } = await fx.service
      .from('profiles')
      .select('invite_email')
      .eq('id', unpriced.studentId)
      .single();
    const again = await book(bookingFor(known?.invite_email as string));
    expect(again.studentId).toBe(unpriced.studentId);
    expect(await salesOf(again.studentId)).toEqual([]);
  });

  it('withdraws the unpaid first lesson when the booking is called off, and issues it again for the next one', async () => {
    const email = newEmail();
    const first = bookingFor(email);
    const { studentId } = await book(first);
    await cancelCalcomBooking(first.uid as string);
    await cancelCalcomBooking(first.uid as string);
    expect((await salesOf(studentId)).map((sale) => sale.status)).toEqual(['cancelled']);
    // Cal.com repeats the booking after it was called off: nothing is sold for it.
    await book(first);
    expect((await salesOf(studentId)).map((sale) => sale.status)).toEqual(['cancelled']);

    await book(bookingFor(email));
    expect((await salesOf(studentId)).map((sale) => sale.status)).toEqual(['cancelled', 'pending']);
  });

  it('issues one first lesson when a new student books twice at the same moment', async () => {
    const email = newEmail();
    const { studentId } = await book(bookingFor(email));
    const { data: sale } = await fx.service
      .from('package_purchases')
      .delete()
      .eq('student_id', studentId)
      .select('id')
      .single();
    expect(sale).not.toBeNull();
    // The second lesson is already there when the first booking gets to the sale.
    const { data: lessons } = await fx.service
      .from('lessons')
      .select('id')
      .eq('student_id', studentId);
    const firstId = lessons?.[0].id as string;
    const secondId = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: studentId,
      title: 'RLS druga rezerwacja',
      scheduled_at: new Date(Date.now() + 9 * DAY).toISOString(),
    });
    const offer = (lessonId: string) =>
      offerFirstLesson(createAdminClient(), {
        teacherId: fx.teacherA.id,
        studentId,
        lessonId,
        startsAt: new Date(Date.now() + 9 * DAY).toISOString(),
      });
    expect(await offer(secondId)).toBeNull();
    expect(await offer(firstId)).not.toBeNull();
    expect(await salesOf(studentId)).toHaveLength(1);
  });

  it('keeps the sale when the booking only moves, was paid, or the teacher issued it', async () => {
    const first = bookingFor(newEmail());
    const { studentId } = await book(first);
    const moved = bookingFor(first.attendees[0].email);
    await rescheduleCalcomBooking(
      { uid: moved.uid, rescheduleUid: first.uid, startTime: moved.startTime },
      moved
    );
    const [sale] = await salesOf(studentId);
    expect(sale.status).toBe('pending');

    await settlePurchase(createAdminClient(), {
      purchaseId: sale.id,
      method: 'transfer',
      paidAt: new Date().toISOString(),
      actorId: null,
    });
    await cancelCalcomBooking(moved.uid);
    expect((await salesOf(studentId)).map((row) => row.status)).toEqual(['paid']);

    await setPrice(null);
    const byHand = bookingFor(newEmail());
    const other = await book(byHand);
    await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: other.studentId,
      payer_id: other.studentId,
      kind: 'first_lesson',
      description: 'RLS pierwsza lekcja',
      lesson_count: 1,
      amount_cents: 8000,
      created_by: fx.teacherA.id,
    });
    await cancelCalcomBooking(byHand.uid);
    expect((await salesOf(other.studentId)).map((row) => row.status)).toEqual(['pending']);
  });
});
