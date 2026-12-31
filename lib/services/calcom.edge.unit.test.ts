import crypto from 'crypto';
import {
  calcomDurationMinutes,
  processCalcomBookingPayload,
  verifyCalcomSignature,
  type CalcomBookingPayload,
} from './calcom';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveStudentId } from './calcom-intake.helpers';
import { resolveCalcomTeacherId } from './calcom-teacher';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock('./calcom-teacher', () => ({ resolveCalcomTeacherId: jest.fn() }));
jest.mock('./calcom-intake.helpers', () => ({
  ...jest.requireActual('./calcom-intake.helpers'),
  resolveStudentId: jest.fn(),
}));

// Built at run time so no secret-shaped literal sits in the repo.
const secret = ['fixture', 'calcom', String(Date.now())].join('-');
const sign = (body: string, key = secret) =>
  crypto.createHmac('sha256', key).update(body, 'utf8').digest('hex');

describe('verifyCalcomSignature: edges', () => {
  it.each([
    ['an empty body', ''],
    ['Polish letters and emoji', '{"title":"Zażółć gęślą jaźń 🎸"}'],
    ['a 100 000 character body', `{"x":"${'a'.repeat(100_000)}"}`],
  ])('accepts a correct signature over %s', (_label, body) => {
    expect(verifyCalcomSignature(body, sign(body), secret)).toBe(true);
  });

  it.each([
    ['a null signature', null],
    ['an empty signature', ''],
    ['text that is not hex', 'zz'.repeat(32)],
    ['odd-length hex', 'abc'],
    ['a signature one byte too long', `${sign('{}')}00`],
    ['a signature one byte too short', sign('{}').slice(0, 62)],
    ['a signature with surrounding spaces', ` ${sign('{}')} `],
  ])('rejects %s', (_label, signature) => {
    expect(verifyCalcomSignature('{}', signature, secret)).toBe(false);
  });

  it.each([
    ['no secret', undefined],
    ['an empty secret', ''],
  ])('fails closed with %s, even for the signature that secret would make', (_label, key) => {
    expect(verifyCalcomSignature('{}', sign('{}', key ?? ''), key)).toBe(false);
  });

  it('rejects a body changed by one character and a signature made with another secret', () => {
    expect(verifyCalcomSignature('{"a":1}', sign('{"a":2}'), secret)).toBe(false);
    expect(verifyCalcomSignature('{}', sign('{}', `${secret}-other`), secret)).toBe(false);
  });
});

describe('calcomDurationMinutes: edges', () => {
  it.each([
    ['no end time', '2026-12-10T16:00:00Z', undefined, 60],
    ['an empty end time', '2026-12-10T16:00:00Z', '', 60],
    ['zero length', '2026-12-10T16:00:00Z', '2026-12-10T16:00:00Z', 60],
    ['end before start', '2026-12-10T17:00:00Z', '2026-12-10T16:00:00Z', 60],
    ['an unreadable end', '2026-12-10T16:00:00Z', 'soon', 60],
    ['an unreadable start', 'later', '2026-12-10T16:00:00Z', 60],
    [
      '10 minutes (raised to the shortest lesson)',
      '2026-12-10T16:00:00Z',
      '2026-12-10T16:10:00Z',
      15,
    ],
    ['29 seconds', '2026-12-10T16:00:00Z', '2026-12-10T16:00:29Z', 15],
    ['15 minutes', '2026-12-10T16:00:00Z', '2026-12-10T16:15:00Z', 15],
    ['180 minutes', '2026-12-10T16:00:00Z', '2026-12-10T19:00:00Z', 180],
    [
      '240 minutes (cut to the longest lesson)',
      '2026-12-10T16:00:00Z',
      '2026-12-10T20:00:00Z',
      180,
    ],
    ['90 minutes', '2026-12-10T16:00:00Z', '2026-12-10T17:30:00Z', 90],
    ['59 min 31 s (rounds to 60)', '2026-12-10T16:00:00Z', '2026-12-10T16:59:31Z', 60],
    [
      'a lesson over midnight in Warsaw',
      '2026-12-10T23:30:00+01:00',
      '2026-12-11T00:30:00+01:00',
      60,
    ],
    ['the spring DST gap in Warsaw', '2026-03-29T01:30:00+01:00', '2026-03-29T03:30:00+02:00', 60],
    [
      'the autumn DST overlap in Warsaw',
      '2026-10-25T02:30:00+02:00',
      '2026-10-25T02:30:00+01:00',
      60,
    ],
    ['a leap day', '2028-02-29T23:30:00Z', '2028-03-01T00:30:00Z', 60],
    [
      'an end in another zone for the same instant',
      '2026-12-10T16:00:00Z',
      '2026-12-10T20:00:00+02:00',
      120,
    ],
  ])('for %s', (_label, start, end, expected) => {
    expect(calcomDurationMinutes(start, end)).toBe(expected);
  });
});

describe('processCalcomBookingPayload: edges', () => {
  const payload = (over: Partial<CalcomBookingPayload> = {}): CalcomBookingPayload => ({
    triggerEvent: 'BOOKING_CREATED',
    uid: 'booking-1',
    startTime: '2026-12-10T16:00:00Z',
    attendees: [{ name: 'Ada', email: 'ada@example.com' }],
    ...over,
  });

  const adminWith = (opts: {
    existing?: { id: string } | null;
    insert?: { data: unknown; error: unknown };
  }) => {
    const insert = jest.fn();
    const query: Record<string, unknown> = {};
    for (const m of ['select', 'eq']) query[m] = () => query;
    query.maybeSingle = async () => ({ data: opts.existing ?? null });
    query.single = async () => opts.insert ?? { data: { id: 'new-lesson' }, error: null };
    query.insert = (row: unknown) => (insert(row), query);
    (createAdminClient as jest.Mock).mockReturnValue({ from: () => query });
    return insert;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (resolveCalcomTeacherId as jest.Mock).mockResolvedValue('teacher-1');
    (resolveStudentId as jest.Mock).mockResolvedValue('student-1');
  });

  it.each([
    ['no attendees', { attendees: [] }],
    ['attendees missing', { attendees: undefined as unknown as CalcomBookingPayload['attendees'] }],
    ['an empty address', { attendees: [{ name: 'A', email: '' }] }],
    [
      'two addresses in one field',
      { attendees: [{ name: 'A', email: 'a@example.com,b@example.com' }] },
    ],
    [
      'a filter-breaking address',
      { attendees: [{ name: 'A', email: 'a),email.eq.x@example.com' }] },
    ],
  ])('throws before touching the database for %s', async (_label, over) => {
    await expect(processCalcomBookingPayload(payload(over))).rejects.toThrow(
      'Cal.com webhook missing or invalid attendee email'
    );
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('passes the normalised address on, uses only the first attendee, and does not change the payload', async () => {
    adminWith({});
    const input = payload({
      attendees: [
        { name: 'Ada', email: '  ADA@Example.com ' },
        { name: 'Bob', email: 'bob@example.com' },
      ],
    });
    const before = JSON.stringify(input);
    await processCalcomBookingPayload(input);
    expect((resolveStudentId as jest.Mock).mock.calls[0][2]).toBe('ada@example.com');
    expect(JSON.stringify(input)).toBe(before);
  });

  it('makes no lesson for a refused attendee and says so', async () => {
    const insert = adminWith({});
    (resolveStudentId as jest.Mock).mockResolvedValue(null);
    await expect(processCalcomBookingPayload(payload())).resolves.toEqual({
      success: true,
      action: 'refused',
      reason: 'not_a_student',
      lessonId: null,
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it('returns the existing lesson of a repeated delivery without inserting', async () => {
    const insert = adminWith({ existing: { id: 'lesson-0' } });
    await expect(processCalcomBookingPayload(payload())).resolves.toMatchObject({
      lessonId: 'lesson-0',
    });
    expect(insert).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a database error',
      { data: null, error: { message: 'Key (email)=(ada@example.com) conflict' } },
    ],
    ['no row and no error', { data: null, error: null }],
  ])('throws a message without the address on %s', async (_label, insert) => {
    adminWith({ insert });
    const error = await processCalcomBookingPayload(payload()).catch((e: Error) => e);
    expect((error as Error).message).toBe('Cal.com webhook: could not create lesson');
  });

  it('inserts a 60-minute lesson when the end time is before the start', async () => {
    const insert = adminWith({});
    await processCalcomBookingPayload(payload({ endTime: '2026-12-10T15:00:00Z' }));
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ duration_minutes: 60, status: 'SCHEDULED' })
    );
  });
});
