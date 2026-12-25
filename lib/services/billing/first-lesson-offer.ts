import 'server-only';

import type { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { FIRST_LESSON } from '@/schemas/BillingSchema';

import { warsawToday } from './billing-dates';
import { loadSale } from './package-sale';
import { FIRST_LESSON_ALREADY_SOLD, storeSale, withdrawSale } from './store-sale';

const log = createLogger('first-lesson-offer');

type AdminClient = ReturnType<typeof createAdminClient>;
type Pair = { teacherId: string; studentId: string };

/**
 * After a new student books: issue the separately paid first lesson, once
 * (OpenProject #2706). Nothing is issued when the teacher set no price for it,
 * or when the student already had a lesson with this teacher or bought
 * anything from them. Safe to repeat for the same booking: the unique index
 * allows one first lesson per student and teacher.
 *
 * It never throws. The booking is worth more than the sale, and the teacher
 * can issue the first lesson by hand from the student's page.
 */
export async function offerFirstLesson(
  admin: AdminClient,
  { teacherId, studentId, lessonId, startsAt }: Pair & { lessonId: string; startsAt: string }
): Promise<{ purchaseId: string } | null> {
  try {
    if (!(await isNewStudent(admin, { teacherId, studentId }, lessonId))) return null;
    const sale = await loadSale(admin, {
      teacherId,
      isAdmin: false,
      studentId,
      packageId: FIRST_LESSON,
    });
    if ('error' in sale) {
      log.info('First lesson not issued after a booking', { reason: sale.error });
      return null;
    }
    const lessonDay = warsawToday(new Date(startsAt));
    const stored = await storeSale(admin, {
      // Paid by the day of the lesson at the latest, however long the usual term is.
      sale: { ...sale, due_on: lessonDay < sale.due_on ? lessonDay : sale.due_on },
      teacherId,
      createdBy: null,
    });
    if (!('error' in stored)) return stored;
    if (stored.error !== FIRST_LESSON_ALREADY_SOLD) {
      log.error('Could not issue the first lesson after a booking', { reason: stored.error });
    }
  } catch (error) {
    log.error('Could not issue the first lesson after a booking', { error });
  }
  return null;
}

/**
 * The booked lesson is still on, and there is no earlier live lesson and no
 * other sale between the two; what was cancelled does not count. Cal.com may
 * repeat a booking after it was called off, and nothing would then take the
 * sale back. "Earlier", so that of two bookings made at once one gets the sale.
 */
async function isNewStudent(admin: AdminClient, pair: Pair, lessonId: string): Promise<boolean> {
  const booked = await admin
    .from('lessons')
    .select('created_at')
    .eq('id', lessonId)
    .eq('status', 'SCHEDULED')
    .is('deleted_at', null)
    .maybeSingle();
  if (booked.error) throw booked.error;
  if (!booked.data) return false;
  const [lessons, sales] = await Promise.all([
    otherLiveLessons(admin, pair, lessonId, booked.data.created_at),
    admin
      .from('package_purchases')
      .select('id')
      .eq('teacher_id', pair.teacherId)
      .eq('student_id', pair.studentId)
      .neq('status', 'cancelled')
      .limit(1),
  ]);
  if (sales.error) throw sales.error;
  return lessons === 0 && sales.data.length === 0;
}

async function otherLiveLessons(
  admin: AdminClient,
  { teacherId, studentId }: Pair,
  lessonId: string,
  createdBefore?: string
): Promise<number> {
  const others = admin
    .from('lessons')
    .select('id')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .neq('id', lessonId)
    .neq('status', 'CANCELLED')
    .is('deleted_at', null);
  const { data, error } = await (
    createdBefore ? others.lt('created_at', createdBefore) : others
  ).limit(1);
  if (error) throw error;
  return data.length;
}

/**
 * The booking was called off: take back the first lesson Strummy issued for it,
 * while it is unpaid and the student has no other lesson coming. A sale the
 * teacher issued (`created_by` set) stays for the teacher to decide. Safe to
 * repeat, and never throws, like the offer.
 */
export async function withdrawFirstLessonOffer(
  admin: AdminClient,
  bookingUid: string
): Promise<void> {
  try {
    const { data: lesson, error } = await admin
      .from('lessons')
      .select('id, teacher_id, student_id')
      .eq('calcom_booking_id', bookingUid)
      .eq('status', 'CANCELLED')
      .maybeSingle();
    if (error) throw error;
    if (!lesson) return;
    const pair = { teacherId: lesson.teacher_id, studentId: lesson.student_id };
    if ((await otherLiveLessons(admin, pair, lesson.id)) > 0) return;

    const offer = await admin
      .from('package_purchases')
      .select('id')
      .eq('teacher_id', pair.teacherId)
      .eq('student_id', pair.studentId)
      .eq('kind', FIRST_LESSON)
      .eq('status', 'pending')
      .is('created_by', null)
      .maybeSingle();
    if (offer.error) throw offer.error;
    if (!offer.data) return;
    const withdrawn = await withdrawSale(admin, {
      purchaseId: offer.data.id,
      teacherId: pair.teacherId,
    });
    // Paid between the two queries: then it stays, as any paid sale does.
    if ('error' in withdrawn) log.info('First lesson offer stays', { reason: withdrawn.error });
  } catch (error) {
    log.error('Could not withdraw the first lesson of a cancelled booking', { error });
  }
}
