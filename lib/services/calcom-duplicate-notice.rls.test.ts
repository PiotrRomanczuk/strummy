/**
 * A possible duplicate student is pointed out, never merged or refused (#2718):
 * after a Cal.com booking in the teacher's inbox, after adding by hand in the
 * answer of POST /api/users. On the real database; no mail is involved.
 */
import { POST } from '@/app/api/users/route';
import { findPossibleDuplicate } from '@/lib/access/possible-duplicate-student';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { processCalcomBookingPayload, type CalcomBookingPayload } from './calcom';

const TAG = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const NAME = `Żaneta Duplikat ${TAG}`;
const DIGITS = String(Date.now()).slice(-9);
/** The student of teacher B, who takes no bookings. */
const OTHER_NAME = `Bożena Cudza ${TAG}`;
const OTHER_DIGITS = String(Number(DIGITS) + 1).padStart(9, '0');

describeIfRls('a possible duplicate student', () => {
  let fx: TwoTeacherFixture;
  const previousTeacher = process.env.CALCOM_TEACHER_PROFILE_ID;
  const added = new Set<string>();
  let count = 0;

  const book = async (name: string, extra: Partial<CalcomBookingPayload> = {}, phone?: string) => {
    count += 1;
    const payload = {
      triggerEvent: 'BOOKING_CREATED',
      uid: `rls-dup-${TAG}-${count}`,
      startTime: new Date(Date.now() + (7 + count) * 86_400_000).toISOString(),
      attendees: [{ name, email: `rls-dup-${TAG}-${count}@example.com`, phoneNumber: phone }],
      ...extra,
    };
    const { studentId } = await processCalcomBookingPayload(payload);
    added.add(studentId);
    return { studentId, payload };
  };
  const notices = async (studentId: string) => {
    const { data, error } = await fx.service
      .from('in_app_notifications')
      .select('profile_id, body, action_url')
      .match({ entity_id: studentId, notification_type: 'possible_duplicate_student' });
    if (error) throw new Error(error.message);
    return data;
  };
  const addByHand = async (body: Record<string, unknown>) => {
    const response = await POST(
      new Request('http://localhost/api/users', {
        method: 'POST',
        body: JSON.stringify({ email: '', isStudent: true, isShadow: true, ...body }),
      })
    );
    const json = await response.json();
    if (json.id) added.add(json.id);
    return { status: response.status, json };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    process.env.CALCOM_TEACHER_PROFILE_ID = fx.teacherA.id;
    for (const { id } of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', id, { is_development: false });
    }
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: NAME,
      phone: `+48 ${DIGITS}`,
    });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, {
      full_name: OTHER_NAME,
      phone: OTHER_DIGITS,
    });
  }, 60_000);

  afterAll(async () => {
    if (previousTeacher === undefined) delete process.env.CALCOM_TEACHER_PROFILE_ID;
    else process.env.CALCOM_TEACHER_PROFILE_ID = previousTeacher;
    if (!fx) return;
    const ids = [...added];
    const parents = await fx.service.from('profiles').select('parent_id').in('id', ids);
    const all = [...ids, ...(parents.data ?? []).flatMap((row) => row.parent_id ?? [])];
    for (const [table, column, values] of [
      ['in_app_notifications', 'entity_id', ids],
      ['package_purchases', 'student_id', ids],
      ['lessons', 'student_id', ids],
      ['profiles', 'id', all],
    ] as const) {
      const { error } = await fx.service.from(table).delete().in(column, values);
      if (error) throw new Error(`${table}: ${error.message}`);
    }
    await fx.cleanup();
  });

  it('a booking under a known name makes a new student and one notice for the teacher', async () => {
    const { studentId, payload } = await book(`  ${NAME.toUpperCase()} `);
    await processCalcomBookingPayload(payload); // Cal.com repeats a webhook

    expect(studentId).not.toBe(fx.studentA1.id);
    expect(await notices(studentId)).toEqual([
      {
        profile_id: fx.teacherA.id,
        body: expect.stringContaining(`the same name: ${NAME}`),
        action_url: `/dashboard/users/${studentId}`,
      },
    ]);
  });

  it('a booking with a known phone number keeps the number and is pointed out', async () => {
    const { studentId } = await book(`Ktoś ${TAG}`, {}, `0048${DIGITS}`);
    const { data } = await fx.service.from('profiles').select('phone').eq('id', studentId).single();
    expect(data?.phone).toBe(`0048${DIGITS}`);
    expect((await notices(studentId))[0].body).toContain(`the same phone number: ${NAME}`);
  });

  it('a child booked by a parent is compared by the name of the child', async () => {
    const answers = { student_or_child: { value: 'Swoje dziecko' } };
    const same = await book(`Rodzic ${TAG}`, {
      responses: { ...answers, child_name: { value: NAME } },
    });
    const other = await book(`Rodzic drugi ${TAG}`, {
      responses: { ...answers, child_name: { value: `Ola ${TAG}` } },
    });
    expect(await notices(same.studentId)).toHaveLength(1);
    expect(await notices(other.studentId)).toEqual([]);
  });

  it('somebody new, and a student the teacher already has, raise no notice', async () => {
    const { studentId, payload } = await book(`Nowa Osoba ${TAG}`);
    await updateRow(fx.service, 'profiles', studentId, { full_name: NAME });
    await processCalcomBookingPayload({ ...payload, uid: `${payload.uid}-second` });
    expect(await notices(studentId)).toEqual([]);
  });

  it('a teacher who adds a student by hand gets the hint with the saved student', async () => {
    await actAs(fx.teacherA);
    const { status, json } = await addByHand({ full_name: NAME });
    expect(status).toBe(201);
    expect(json.possibleDuplicate).toMatchObject({ fullName: NAME, sameBy: 'name' });

    const fresh = await addByHand({ full_name: `Zupełnie Inna ${TAG}` });
    expect(fresh.json.possibleDuplicate).toBeNull();
  });

  // A booking is read with the admin client, so no policy hides the other teacher's students.
  it.each([
    ['name', OTHER_NAME, undefined],
    ['phone', `Ktoś Inny ${TAG}`, OTHER_DIGITS],
  ])("a booking with the %s of another teacher's student is not pointed out", async (...given) => {
    const [sameBy, name, phone] = given;
    const { studentId } = await book(name, {}, phone);
    expect(await notices(studentId)).toEqual([]);

    // Their own teacher would be told: the two do look like one person.
    const forTheirTeacher = findPossibleDuplicate(createAdminClient(), fx.teacherB.id, studentId);
    expect(await forTheirTeacher).toMatchObject({ id: fx.studentB1.id, sameBy });
  });

  it("another teacher's student is never named", async () => {
    await actAs(fx.teacherB);
    const { status, json } = await addByHand({ full_name: NAME, phone: DIGITS });
    expect(status).toBe(201);
    expect(json.possibleDuplicate).toBeNull();
  });

  it('a phone number too short to tell people apart is not compared', async () => {
    const { studentId } = await book(`Krótki Numer ${TAG}`, {}, '123');
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { phone: '123' });
    expect(await findPossibleDuplicate(createAdminClient(), fx.teacherA.id, studentId)).toBeNull();
  });
});
