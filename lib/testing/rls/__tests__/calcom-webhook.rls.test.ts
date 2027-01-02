/**
 * Cal.com webhook on the real dev database (#1238).
 *
 * The route is called with a genuinely HMAC-signed body, exactly as Cal.com
 * sends it; only Cal.com itself is absent. Unit tests with a mocked client
 * cannot show that the unique booking id, the status guard and the teacher
 * check hold in Postgres.
 */

import '@/tests/helpers/no-log-persist';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';

import { describeIfRls, createServiceClient, createRlsUser } from '../index';
import { readRlsEnv } from '../env';

// Built at run time so secret scanners do not read it as a real secret.
const SECRET = ['rls', 'calcom', String(Date.now())].join('-');

type Json = { result?: { action?: string; lessonId?: string | null } } & Record<string, unknown>;

describeIfRls('Cal.com webhook — real database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const email = `calcom-student-${token}@guitarcrm.local`;
  const refusedEmail = `calcom-refused-${token}@guitarcrm.local`;
  const craftedEmail = `calcom-crafted-${token}@example.com),is_admin.eq.true`;
  const uid = (name: string) => `rls-${name}-${token}`;
  const savedEnv = { ...process.env };

  let teacher: { id: string; userId: string };
  let POST: (req: NextRequest) => Promise<Response>;

  const sign = (body: string, secret = SECRET) =>
    crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');

  /** `signature`: undefined = a valid one, '' = none, anything else = as given. */
  async function send(triggerEvent: string, payload: Record<string, unknown>, signature?: string) {
    const body = JSON.stringify({ triggerEvent, payload });
    const headers: Record<string, string> = {};
    if (signature !== '') headers['x-cal-signature-256'] = signature ?? sign(body);
    const res = await POST(
      new NextRequest('http://localhost/api/webhooks/calcom', { method: 'POST', body, headers })
    );
    return { status: res.status, json: (await res.json()) as Json };
  }

  const booking = (name: string, start: string, end: string, extra = {}) => ({
    uid: uid(name),
    startTime: start,
    endTime: end,
    attendees: [{ name: 'RLS Booker', email }],
    ...extra,
  });

  async function lessonsOf(bookingUid: string) {
    const { data, error } = await service
      .from('lessons')
      .select('id, status, scheduled_at, duration_minutes, student_id, teacher_id')
      .eq('calcom_booking_id', bookingUid);
    if (error) throw new Error(error.message);
    return data ?? [];
  }

  beforeAll(async () => {
    process.env.CALCOM_WEBHOOK_SECRET = SECRET;
    teacher = await createRlsUser(service, 'teacher', `calcom-${token}`);
    process.env.CALCOM_TEACHER_PROFILE_ID = teacher.id;
    // The route builds its own admin client: aim it at the stack the suite uses.
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = env.supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY = env.serviceRoleKey;
    ({ POST } = await import('@/app/api/webhooks/calcom/route'));
  }, 30_000);

  afterAll(async () => {
    // Our lessons first (exact token suffix), then the shadow student they made.
    await service.from('lessons').delete().like('calcom_booking_id', `%-${token}`);
    const addresses = [email, refusedEmail, craftedEmail];
    await service.from('profiles').delete().in('invite_email', addresses);
    if (teacher) await service.auth.admin.deleteUser(teacher.userId);
    process.env = savedEnv;
  }, 30_000);

  it('rejects a missing or wrong signature and writes nothing', async () => {
    const payload = booking('forged', '2026-12-20T10:00:00.000Z', '2026-12-20T11:00:00.000Z');
    expect((await send('BOOKING_CREATED', payload, '')).status).toBe(401);
    expect((await send('BOOKING_CREATED', payload, sign('{}'))).status).toBe(401);
    expect(await lessonsOf(uid('forged'))).toHaveLength(0);
  });

  it('BOOKING_CREATED makes one lesson for the named teacher; a repeat adds none', async () => {
    const payload = booking('create', '2026-12-21T10:00:00.000Z', '2026-12-21T10:45:00.000Z');
    const first = await send('BOOKING_CREATED', payload);
    const second = await send('BOOKING_CREATED', payload);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.json.result?.lessonId).toBe(first.json.result?.lessonId);

    const rows = await lessonsOf(uid('create'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      status: 'SCHEDULED',
      teacher_id: teacher.id,
      duration_minutes: 45,
    });
    expect(new Date(rows[0].scheduled_at).toISOString()).toBe(payload.startTime);
    const { data: student } = await service
      .from('profiles')
      .select('full_name, invite_email, is_shadow, is_student, student_status')
      .eq('id', rows[0].student_id)
      .single();
    expect(student).toEqual({
      full_name: 'RLS Booker',
      invite_email: email,
      is_shadow: true,
      is_student: true,
      student_status: 'active',
    });
  });

  it('stores a booking of any length within the lesson limits; without a uid it makes none', async () => {
    const short = booking('short', '2026-12-21T12:00:00.000Z', '2026-12-21T12:10:00.000Z');
    const long = booking('long', '2026-12-21T13:00:00.000Z', '2026-12-21T17:00:00.000Z');
    expect((await send('BOOKING_CREATED', short)).status).toBe(200);
    expect((await send('BOOKING_CREATED', long)).status).toBe(200);
    expect((await lessonsOf(uid('short')))[0].duration_minutes).toBe(15);
    expect((await lessonsOf(uid('long')))[0].duration_minutes).toBe(180);

    const noUid = await send('BOOKING_CREATED', { ...short, uid: undefined });
    expect(noUid.status).toBe(400);
  });

  it('BOOKING_CANCELLED cancels once; a repeat and an unknown uid change nothing', async () => {
    await send(
      'BOOKING_CREATED',
      booking('cancel', '2026-12-22T10:00:00.000Z', '2026-12-22T11:00:00.000Z')
    );
    const first = await send('BOOKING_CANCELLED', { uid: uid('cancel') });
    const again = await send('BOOKING_CANCELLED', { uid: uid('cancel') });
    const unknown = await send('BOOKING_CANCELLED', { uid: uid('never-booked') });
    expect(first.json.result?.action).toBe('cancelled');
    expect(again.json.result).toMatchObject({ action: 'unchanged', lessonId: null });
    expect(unknown.json.result?.action).toBe('unchanged');
    expect((await lessonsOf(uid('cancel')))[0].status).toBe('CANCELLED');
  });

  it('a lesson that already took place is not cancelled by the webhook', async () => {
    const made = await send(
      'BOOKING_CREATED',
      booking('done', '2026-12-23T10:00:00.000Z', '2026-12-23T11:00:00.000Z')
    );
    await service
      .from('lessons')
      .update({ status: 'COMPLETED' })
      .eq('id', made.json.result?.lessonId ?? '');
    await send('BOOKING_CANCELLED', { uid: uid('done') });
    expect((await lessonsOf(uid('done')))[0].status).toBe('COMPLETED');
  });

  it('BOOKING_RESCHEDULED moves the same lesson to the new slot and uid, once', async () => {
    const made = await send(
      'BOOKING_CREATED',
      booking('old', '2026-12-24T10:00:00.000Z', '2026-12-24T11:00:00.000Z')
    );
    const change = booking('new', '2026-12-26T12:00:00.000Z', '2026-12-26T12:30:00.000Z', {
      rescheduleUid: uid('old'),
    });
    const moved = await send('BOOKING_RESCHEDULED', change);
    expect(moved.json.result).toMatchObject({
      action: 'rescheduled',
      lessonId: made.json.result?.lessonId,
    });
    expect(await lessonsOf(uid('old'))).toHaveLength(0);
    const rows = await lessonsOf(uid('new'));
    expect(rows).toHaveLength(1);
    expect(new Date(rows[0].scheduled_at).toISOString()).toBe('2026-12-26T12:00:00.000Z');
    expect(rows[0].duration_minutes).toBe(30);

    const repeat = await send('BOOKING_RESCHEDULED', change);
    expect(repeat.json.result?.action).toBe('unchanged');
    expect(await lessonsOf(uid('new'))).toHaveLength(1);
  });

  it('BOOKING_RESCHEDULED after the new booking already arrived keeps it and cancels the old lesson', async () => {
    const arrived = booking('second', '2027-01-12T12:00:00.000Z', '2027-01-12T13:00:00.000Z');
    await send(
      'BOOKING_CREATED',
      booking('first', '2027-01-11T10:00:00.000Z', '2027-01-11T11:00:00.000Z')
    );
    const made = await send('BOOKING_CREATED', arrived);
    const res = await send('BOOKING_RESCHEDULED', { ...arrived, rescheduleUid: uid('first') });

    expect(res.json.result).toMatchObject({
      action: 'unchanged',
      lessonId: made.json.result?.lessonId,
    });
    expect(await lessonsOf(uid('first'))).toMatchObject([{ status: 'CANCELLED' }]);
    expect(await lessonsOf(uid('second'))).toMatchObject([{ status: 'SCHEDULED' }]);
  });

  it('BOOKING_RESCHEDULED for a booking the app never saw creates exactly one lesson', async () => {
    const res = await send(
      'BOOKING_RESCHEDULED',
      booking('late', '2026-12-27T10:00:00.000Z', '2026-12-27T10:45:00.000Z', {
        rescheduleUid: uid('unseen'),
      })
    );
    expect(res.status).toBe(200);
    // Like a new booking: the lesson in the new slot, named in the answer.
    expect(res.json.result?.action).toBe('created');
    expect(await lessonsOf(uid('late'))).toMatchObject([
      {
        id: res.json.result?.lessonId,
        status: 'SCHEDULED',
        scheduled_at: '2026-12-27T10:00:00+00:00',
        duration_minutes: 45,
      },
    ]);
    expect(await lessonsOf(uid('unseen'))).toHaveLength(0);
  });

  it('refuses a booking when the configured profile is not a teacher; no lesson or student is made', async () => {
    const stranger = await createRlsUser(service, 'student', `calcom-notteacher-${token}`);
    const previous = process.env.CALCOM_TEACHER_PROFILE_ID;
    process.env.CALCOM_TEACHER_PROFILE_ID = stranger.id;
    try {
      const res = await send(
        'BOOKING_CREATED',
        booking('wrongteacher', '2026-12-28T10:00:00.000Z', '2026-12-28T11:00:00.000Z', {
          attendees: [{ name: 'RLS Refused', email: refusedEmail }],
        })
      );
      expect(res.status).toBe(500);
      expect(JSON.stringify(res.json)).not.toContain(stranger.id);
      expect(await lessonsOf(uid('wrongteacher'))).toHaveLength(0);
      const made = await service.from('profiles').select('id').eq('invite_email', refusedEmail);
      expect(made).toMatchObject({ error: null, data: [] });
    } finally {
      process.env.CALCOM_TEACHER_PROFILE_ID = previous;
      await service.auth.admin.deleteUser(stranger.userId);
    }
  });

  it('rejects an attendee e-mail that would alter a PostgREST filter', async () => {
    const res = await send('BOOKING_CREATED', {
      ...booking('inject', '2026-12-29T10:00:00.000Z', '2026-12-29T11:00:00.000Z'),
      attendees: [{ name: 'x', email: craftedEmail }],
    });
    expect(res.status).toBe(400);
    expect(await lessonsOf(uid('inject'))).toHaveLength(0);
  });
});
