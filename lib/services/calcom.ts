import 'server-only';
import crypto from 'crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { clampLessonMinutes } from '@/lib/calendar/calendar-utils';
import { offerFirstLesson } from '@/lib/services/billing/first-lesson-offer';
import { parseCalcomEmail } from '@/schemas/CalcomWebhookSchema';
import { extractIntakeAnswers, resolveStudentId } from './calcom-intake.helpers';
import { resolveCalcomTeacherId } from './calcom-teacher';

const log = createLogger('calcom');

export interface CalcomAttendee {
  name: string;
  email: string;
  phoneNumber?: string;
}

export interface CalcomBookingResponse {
  label?: string;
  value: unknown;
}

export interface CalcomBookingPayload {
  triggerEvent: string;
  /** Stored as `lessons.calcom_booking_id`: a repeated delivery finds its lesson by it. */
  uid: string;
  /** BOOKING_RESCHEDULED only: the uid of the booking this one replaces. */
  rescheduleUid?: string;
  startTime: string;
  endTime?: string;
  title?: string;
  description?: string;
  attendees: CalcomAttendee[];
  responses?: Record<string, CalcomBookingResponse>;
}

/**
 * `refused`: no lesson was made and the teacher decides by hand. It is an
 * answer, not an error, so Cal.com does not deliver the booking again.
 */
export type CalcomBookingResult =
  | { success: true; action: 'created'; lessonId: string; studentId: string }
  | { success: true; action: 'refused'; reason: 'not_a_student'; lessonId: null };

/**
 * Fails closed: no secret or no signature means the request is rejected. The
 * comparison is constant-time and only runs on buffers of equal length.
 */
export function verifyCalcomSignature(
  rawBody: string,
  signature: string | null,
  secret: string | undefined
): boolean {
  if (!secret || !signature) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest();
  const received = Buffer.from(signature, 'hex');
  if (received.length !== expected.length) return false;
  return crypto.timingSafeEqual(received, expected);
}

/** The booking page sells 60-minute lessons; used when Cal.com sends no `endTime`. */
export const CALCOM_DEFAULT_DURATION_MINUTES = 60;

export function calcomDurationMinutes(startTime: string, endTime?: string): number {
  if (!endTime) return CALCOM_DEFAULT_DURATION_MINUTES;
  const ms = new Date(endTime).getTime() - new Date(startTime).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return CALCOM_DEFAULT_DURATION_MINUTES;
  return clampLessonMinutes(ms / 60_000);
}

async function resolveLessonId(
  admin: ReturnType<typeof createAdminClient>,
  teacherId: string,
  studentId: string,
  payload: CalcomBookingPayload
): Promise<string> {
  const { data: existingLesson } = await admin
    .from('lessons')
    .select('id')
    .eq('calcom_booking_id', payload.uid)
    .maybeSingle();

  if (existingLesson) return existingLesson.id;

  const { data: lesson, error: lessonError } = await admin
    .from('lessons')
    .insert({
      teacher_id: teacherId,
      student_id: studentId,
      scheduled_at: payload.startTime,
      duration_minutes: calcomDurationMinutes(payload.startTime, payload.endTime),
      calcom_booking_id: payload.uid,
      status: 'SCHEDULED',
    })
    .select('id')
    .single();

  if (lessonError || !lesson) {
    log.error('Error creating lesson from Cal.com booking:', lessonError);
    throw new Error('Cal.com webhook: could not create lesson');
  }
  return lesson.id;
}

export async function processCalcomBookingPayload(
  payload: CalcomBookingPayload
): Promise<CalcomBookingResult> {
  const attendee = payload.attendees?.[0];
  const email = parseCalcomEmail(attendee?.email);
  if (!attendee || !email) {
    throw new Error('Cal.com webhook missing or invalid attendee email');
  }

  const admin = createAdminClient();
  const intake = extractIntakeAnswers(payload.responses);

  const teacherId = await resolveCalcomTeacherId(admin);
  const studentId = await resolveStudentId(admin, attendee, email, intake);
  if (!studentId) {
    return { success: true, action: 'refused', reason: 'not_a_student', lessonId: null };
  }
  const lessonId = await resolveLessonId(admin, teacherId, studentId, payload);
  // Adults only for now (owner decision 2026-12-06): for a child the teacher issues it by hand.
  if (!intake.isForChild) {
    const startsAt = payload.startTime;
    await offerFirstLesson(admin, { teacherId, studentId, lessonId, startsAt });
  }

  return { success: true, action: 'created', lessonId, studentId };
}
