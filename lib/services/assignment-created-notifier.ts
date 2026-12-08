import { createLogger } from '@/lib/logger';
import { queueNotification } from '@/lib/services/notification-service';

const log = createLogger('assignment-created-notifier');

/**
 * Tells the student a new assignment is waiting (e-mail and in-app per their
 * settings). Best effort: a failure is logged and never blocks the assignment.
 */
export async function notifyAssignmentCreated(
  assignmentId: string,
  studentId: string,
  title: string
): Promise<void> {
  try {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE || '';
    await queueNotification({
      type: 'assignment_created',
      recipientUserId: studentId,
      templateData: {
        assignmentTitle: title,
        assignmentLink: `${baseUrl}/dashboard/assignments/${assignmentId}`,
      },
      entityType: 'assignment',
      entityId: assignmentId,
      priority: 6,
    });
  } catch (error) {
    log.error('Failed to queue assignment_created notification', { error });
  }
}
