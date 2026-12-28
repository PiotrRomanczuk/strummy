import { createLogger } from '@/lib/logger';
import { queueNotification } from '@/lib/services/notification-service';

const log = createLogger('assignment-created-notifier');

/** What an insert has to return for the notice: the homework and both people. */
export const CREATED_ASSIGNMENT_SELECT =
  'id, title, description, due_date, student_id, teacher:profiles!assignments_teacher_id_fkey(full_name), student:profiles!assignments_student_id_fkey(full_name, locale)';

export interface CreatedAssignment {
  id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  student_id: string;
  teacher?: { full_name: string | null } | null;
  student?: { full_name: string | null; locale?: string | null } | null;
}

/**
 * "Friday, January 1, 2027" / "piątek, 1 stycznia 2027". A due date is a
 * calendar day, read as midnight UTC, so UTC is the zone that keeps the day.
 */
const dueDayText = (dueDate: string, locale: string | null | undefined): string =>
  new Date(dueDate).toLocaleDateString(locale === 'pl' ? 'pl-PL' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });

/**
 * Tells the student a new assignment is waiting (e-mail and in-app per their
 * settings): what, from whom and by when. Best effort: a failure is logged and
 * never blocks the assignment.
 */
export async function notifyAssignmentCreated(assignment: CreatedAssignment): Promise<void> {
  try {
    const { student, teacher, due_date: dueDate } = assignment;
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE || '';
    await queueNotification({
      type: 'assignment_created',
      recipientUserId: assignment.student_id,
      templateData: {
        studentName: student?.full_name || undefined,
        teacherName: teacher?.full_name || undefined,
        assignmentTitle: assignment.title,
        assignmentDescription: assignment.description || undefined,
        dueDate: dueDate ? dueDayText(dueDate, student?.locale) : undefined,
        assignmentLink: `${baseUrl}/dashboard/assignments/${assignment.id}`,
      },
      entityType: 'assignment',
      entityId: assignment.id,
      priority: 6,
    });
  } catch (error) {
    log.error('Failed to queue assignment_created notification', { error });
  }
}
