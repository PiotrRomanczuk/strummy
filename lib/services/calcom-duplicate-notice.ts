import 'server-only';

import { findPossibleDuplicate } from '@/lib/access/possible-duplicate-student';
import { teachesStudent } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';
import type { createAdminClient } from '@/lib/supabase/admin';

import { createInAppNotification } from './in-app-notification-service';
import { generateInAppContent, getPriorityForType } from './notification-in-app-content';
import { acceptsNotification } from './notification-service';

const log = createLogger('calcom');
const TYPE = 'possible_duplicate_student';

/**
 * Tells the teacher, in the app only, that whoever has just booked through
 * Cal.com looks like a student they already have: somebody who books with
 * another address gets a second card (#2718).
 *
 * Call it after the profile is known and before the lesson is saved: the lesson
 * makes the person the teacher's student, so a repeated webhook or a second
 * booking finds them taught already and says nothing. Never throws.
 */
export async function warnAboutDuplicateBooking(
  admin: ReturnType<typeof createAdminClient>,
  teacherId: string,
  studentId: string
): Promise<void> {
  try {
    if (await teachesStudent(admin, teacherId, studentId)) return;
    const duplicate = await findPossibleDuplicate(admin, teacherId, studentId);
    if (!duplicate || !(await acceptsNotification(teacherId, TYPE))) return;

    const { data } = await admin
      .from('profiles')
      .select('full_name')
      .eq('id', studentId)
      .maybeSingle();
    await createInAppNotification({
      type: TYPE,
      recipientUserId: teacherId,
      ...generateInAppContent(TYPE, {
        studentId,
        studentName: data?.full_name,
        similarName: duplicate.fullName,
        sameBy: duplicate.sameBy,
      }),
      entityType: 'profile',
      entityId: studentId,
      priority: getPriorityForType(TYPE),
    });
  } catch (error) {
    log.error('The notice about a possible duplicate was not written', { error, studentId });
  }
}
