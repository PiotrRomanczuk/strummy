import { cancelCalcomBooking, rescheduleCalcomBooking } from './calcom-booking-changes';
import { processCalcomBookingPayload, type CalcomBookingPayload } from './calcom';
import { createAdminClient } from '@/lib/supabase/admin';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));
jest.mock('./calcom', () => ({
  ...jest.requireActual('./calcom'),
  processCalcomBookingPayload: jest.fn(),
}));

type Result = { data: unknown; error: { message: string } | null };

/** Queued results, one per `from()` call; records every chained call. */
function mockAdmin(results: Result[]) {
  const calls: Array<[string, unknown[]]> = [];
  const from = jest.fn(() => {
    const result = results.shift() ?? { data: null, error: null };
    const query: Record<string, unknown> = {};
    for (const m of ['select', 'update', 'eq', 'is']) {
      query[m] = (...args: unknown[]) => (calls.push([m, args]), query);
    }
    query.maybeSingle = async () => result;
    query.then = (resolve: (r: Result) => void) => resolve(result);
    return query;
  });
  (createAdminClient as jest.Mock).mockReturnValue({ from });
  return { calls, from };
}

const change = {
  uid: 'new',
  rescheduleUid: 'old',
  startTime: '2026-12-10T16:00:00Z',
  endTime: '2026-12-10T17:00:00Z',
};
const payload: CalcomBookingPayload = {
  triggerEvent: 'BOOKING_RESCHEDULED',
  ...change,
  attendees: [{ name: 'Ada', email: 'ada@example.com' }],
};

beforeEach(() => jest.clearAllMocks());

describe('cancelCalcomBooking: edges', () => {
  it.each([
    ['no rows come back', { data: [], error: null }],
    ['the data is null without an error', { data: null, error: null }],
  ])('is unchanged when %s', async (_label, result) => {
    mockAdmin([result]);
    await expect(cancelCalcomBooking('uid-1')).resolves.toEqual({
      success: true,
      action: 'unchanged',
      lessonId: null,
    });
  });

  it('takes the first lesson when several come back, and only touches SCHEDULED, undeleted ones', async () => {
    const { calls } = mockAdmin([{ data: [{ id: 'a' }, { id: 'b' }], error: null }]);
    await expect(cancelCalcomBooking('uid-1')).resolves.toMatchObject({
      action: 'cancelled',
      lessonId: 'a',
    });
    expect(calls).toEqual(
      expect.arrayContaining([
        ['eq', ['calcom_booking_id', 'uid-1']],
        ['eq', ['status', 'SCHEDULED']],
        ['is', ['deleted_at', null]],
      ])
    );
  });

  it('throws a fixed message, without the uid, when the update fails', async () => {
    mockAdmin([{ data: null, error: { message: 'boom uid-secret' } }]);
    await expect(cancelCalcomBooking('uid-secret')).rejects.toThrow(
      'Cal.com webhook: could not cancel lesson'
    );
  });
});

describe('rescheduleCalcomBooking: edges', () => {
  it.each([
    ['the end is before the start', { endTime: '2026-12-10T15:00:00Z' }],
    ['the end is the start', { endTime: '2026-12-10T16:00:00Z' }],
    ['there is no end', { endTime: undefined }],
  ])('moves the lesson with a 60-minute length when %s', async (_label, over) => {
    const moved = { ...change, ...over };
    const { calls } = mockAdmin([
      { data: null, error: null }, // nothing under the new uid
      { data: [{ id: 'lesson-1' }], error: null }, // old lesson moved
    ]);
    await expect(rescheduleCalcomBooking(moved, payload)).resolves.toMatchObject({
      action: 'rescheduled',
      lessonId: 'lesson-1',
    });
    expect(calls).toEqual(
      expect.arrayContaining([
        [
          'update',
          [{ scheduled_at: moved.startTime, duration_minutes: 60, calcom_booking_id: 'new' }],
        ],
        ['eq', ['calcom_booking_id', 'old']],
      ])
    );
  });

  it('moves a lesson into the past as told: Cal.com has already validated the slot', async () => {
    const { from } = mockAdmin([
      { data: null, error: null },
      { data: [{ id: 'lesson-1' }], error: null },
    ]);
    await expect(
      rescheduleCalcomBooking(
        { ...change, startTime: '2020-01-01T10:00:00Z', endTime: '2020-01-01T11:00:00Z' },
        payload
      )
    ).resolves.toMatchObject({ action: 'rescheduled' });
    expect(from).toHaveBeenCalledTimes(2);
  });

  it('throws a fixed message when the move fails', async () => {
    mockAdmin([
      { data: null, error: null },
      { data: null, error: { message: 'check constraint' } },
    ]);
    await expect(rescheduleCalcomBooking(change, payload)).rejects.toThrow(
      'Cal.com webhook: could not reschedule lesson'
    );
  });

  it("falls back to a new booking with the new uid and leaves the caller's payload as it was", async () => {
    mockAdmin([
      { data: null, error: null },
      { data: [], error: null },
    ]);
    (processCalcomBookingPayload as jest.Mock).mockResolvedValue({
      success: true,
      action: 'created',
    });
    const frozen = Object.freeze({ ...payload, uid: 'something-else' });
    await rescheduleCalcomBooking(change, frozen);
    expect((processCalcomBookingPayload as jest.Mock).mock.calls[0][0]).toMatchObject({
      uid: 'new',
    });
    expect(frozen.uid).toBe('something-else');
  });

  it('keeps the lesson of the new uid and cancels only the old booking when the event repeats', async () => {
    const { calls } = mockAdmin([
      { data: { id: 'lesson-new' }, error: null },
      { data: [], error: null },
    ]);
    await expect(rescheduleCalcomBooking(change, payload)).resolves.toEqual({
      success: true,
      action: 'unchanged',
      lessonId: 'lesson-new',
    });
    expect(calls).toEqual(expect.arrayContaining([['eq', ['calcom_booking_id', 'old']]]));
  });
});
