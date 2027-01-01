import crypto from 'crypto';
import {
  verifyCalcomSignature,
  processCalcomBookingPayload,
  CalcomBookingPayload,
} from '../calcom';
import { createAdminClient } from '@/lib/supabase/admin';

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

const TEACHER_ID = '11111111-1111-4111-8111-111111111111';

describe('Cal.com Integration Service', () => {
  const mockSupabase = {
    from: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CALCOM_TEACHER_PROFILE_ID = TEACHER_ID;
    (createAdminClient as jest.Mock).mockReturnValue(mockSupabase);
  });

  afterAll(() => {
    delete process.env.CALCOM_TEACHER_PROFILE_ID;
  });

  describe('teacher from configuration', () => {
    const payload: CalcomBookingPayload = {
      triggerEvent: 'BOOKING_CREATED',
      uid: 'cal_booking_1',
      startTime: '2026-08-10T10:00:00.000Z',
      attendees: [{ name: 'Test Booker', email: 'booker@example.com' }],
    };

    it.each([undefined, '', 'not-a-uuid'])(
      'refuses to guess a teacher when CALCOM_TEACHER_PROFILE_ID is %p',
      async (value) => {
        if (value === undefined) delete process.env.CALCOM_TEACHER_PROFILE_ID;
        else process.env.CALCOM_TEACHER_PROFILE_ID = value;

        await expect(processCalcomBookingPayload(payload)).rejects.toThrow(
          'CALCOM_TEACHER_PROFILE_ID is not set'
        );
        expect(mockSupabase.from).not.toHaveBeenCalled();
      }
    );

    it('refuses a configured profile that is not a teacher or admin', async () => {
      const roles = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      };
      mockSupabase.from.mockImplementation((table: string) => (table === 'profiles' ? roles : {}));

      await expect(processCalcomBookingPayload(payload)).rejects.toThrow(
        'is not a teacher or admin'
      );
      expect(roles.eq).toHaveBeenCalledWith('id', TEACHER_ID);
      expect(mockSupabase.from).not.toHaveBeenCalledWith('lessons');
    });
  });

  describe('verifyCalcomSignature', () => {
    it('fails closed: returns false when no secret is configured', () => {
      expect(verifyCalcomSignature('rawbody', 'sig', undefined)).toBe(false);
      expect(verifyCalcomSignature('rawbody', 'sig', '')).toBe(false);
      expect(verifyCalcomSignature('rawbody', null, undefined)).toBe(false);
    });

    it.each([
      [
        'a wrong secret',
        (body: string) => crypto.createHmac('sha256', 'other').update(body).digest('hex'),
      ],
      [
        'a truncated signature',
        (body: string) =>
          crypto.createHmac('sha256', 'mysecret').update(body).digest('hex').slice(2),
      ],
      [
        'an over-long signature',
        (body: string) => `${crypto.createHmac('sha256', 'mysecret').update(body).digest('hex')}00`,
      ],
      ['a non-hex signature', () => 'not-hex-at-all'],
    ])('returns false (no exception) for %s', (_label, makeSig) => {
      const body = JSON.stringify({ test: 123 });
      expect(verifyCalcomSignature(body, makeSig(body), 'mysecret')).toBe(false);
    });

    it('accepts the same signature in upper-case hex (decoding is case-insensitive)', () => {
      const body = JSON.stringify({ test: 123 });
      const sig = crypto.createHmac('sha256', 'mysecret').update(body).digest('hex');
      expect(verifyCalcomSignature(body, sig.toUpperCase(), 'mysecret')).toBe(true);
    });

    it('returns false when signature is missing', () => {
      expect(verifyCalcomSignature('rawbody', null, 'secret')).toBe(false);
    });

    it('verifies valid HMAC sha256 signature', () => {
      const secret = 'mysecret';
      const body = JSON.stringify({ test: 123 });
      const validSig = crypto.createHmac('sha256', secret).update(body).digest('hex');

      expect(verifyCalcomSignature(body, validSig, secret)).toBe(true);
    });
  });

  describe('processCalcomBookingPayload', () => {
    it('throws if no attendee email is present', async () => {
      const payload: CalcomBookingPayload = {
        triggerEvent: 'BOOKING_CREATED',
        uid: 'cal_booking_1',
        startTime: '2026-08-10T10:00:00Z',
        attendees: [],
      };

      await expect(processCalcomBookingPayload(payload)).rejects.toThrow(
        'Cal.com webhook missing or invalid attendee email'
      );
    });

    it.each(['x@y.pl,is_admin.eq.true', 'x@y.pl)', '', undefined])(
      'refuses attendee e-mail %p before touching the database',
      async (email) => {
        await expect(
          processCalcomBookingPayload({
            triggerEvent: 'BOOKING_CREATED',
            uid: 'cal_booking_1',
            startTime: '2026-08-10T10:00:00.000Z',
            attendees: [{ name: 'X', email: email as string }],
          })
        ).rejects.toThrow('missing or invalid attendee email');
        expect(mockSupabase.from).not.toHaveBeenCalled();
      }
    );

    it('creates shadow student profile and schedules trial lesson on BOOKING_CREATED', async () => {
      const payload: CalcomBookingPayload = {
        triggerEvent: 'BOOKING_CREATED',
        uid: 'cal_booking_123',
        startTime: '2026-08-10T10:00:00.000Z',
        endTime: '2026-08-10T10:45:00.000Z',
        title: 'Trial Lesson - Guitar',
        description: 'First lesson with beginner student',
        attendees: [{ name: 'Alex Smith', email: 'alex@example.com' }],
      };

      // Mock teacher query
      const mockTeacherChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: { id: TEACHER_ID } }),
      };

      // Mock profiles lookup (existing profile null)
      const mockProfilesChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null }),
        insert: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: { id: 'student_uuid_1' }, error: null }),
      };

      // Mock lessons lookup and insert
      const mockLessonsChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null }),
        insert: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: { id: 'lesson_uuid_1' }, error: null }),
      };

      // The first profiles query is the teacher check, the rest are the student's.
      let isTeacherChecked = false;
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'profiles' && !isTeacherChecked) {
          isTeacherChecked = true;
          return mockTeacherChain;
        }
        if (table === 'profiles') return mockProfilesChain;
        if (table === 'lessons') return mockLessonsChain;
        return {};
      });

      const result = await processCalcomBookingPayload(payload);

      expect(result).toEqual({
        success: true,
        action: 'created',
        lessonId: 'lesson_uuid_1',
        studentId: 'student_uuid_1',
      });

      expect(mockProfilesChain.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          full_name: 'Alex Smith',
          invite_email: 'alex@example.com',
          is_shadow: true,
          is_student: true,
          student_status: 'active',
        })
      );

      expect(mockLessonsChain.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          teacher_id: TEACHER_ID,
          student_id: 'student_uuid_1',
          scheduled_at: '2026-08-10T10:00:00.000Z',
          duration_minutes: 45,
          calcom_booking_id: 'cal_booking_123',
          status: 'SCHEDULED',
        })
      );
    });
  });
});
