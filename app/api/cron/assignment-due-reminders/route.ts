/**
 * Cron Job: Assignment Due Reminders
 *
 * Runs daily at 9 AM to find assignments due in 2 days
 * and queue reminder notifications for students.
 *
 * Schedule: Daily at 9:00 AM
 */

import { NextResponse } from 'next/server';
import { withoutEndedPairs } from '@/lib/access/ended-collaboration';
import { createAdminClient } from '@/lib/supabase/admin';
import { queueNotification } from '@/lib/services/notification-service';
import { getConfiguredBaseUrl } from '@/lib/email/templates/base-template';
import {
  logCronStart,
  logCronComplete,
  logCronError,
  logError,
} from '@/lib/notifications/notification-logger';
import { verifyCronSecret } from '@/lib/auth/cron-auth';
import { batchOutcome } from '@/lib/cron/job-outcome';
import { reminderWindow } from '@/lib/notifications/reminder-window';
import { formatLongDate, recipientLocale } from '@/lib/email/recipient-dates';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authError = verifyCronSecret(request);
  if (authError) return authError;

  const startTime = Date.now();

  try {
    logCronStart('assignment-due-reminders');

    const supabase = createAdminClient();

    // Every assignment that reaches the 48 h mark before the next (daily)
    // dispatcher run — the fixed 47–49 h band only ever matched a two-hour
    // slice of the day (the same bug lesson-reminders had).
    const { start: startWindow, end: endWindow } = reminderWindow(new Date(), 48);

    const { data: found, error } = await supabase
      .from('assignments')
      .select(
        `
        id,
        title,
        description,
        due_date,
        teacher_id,
        student_id,
        student_profile:profiles!assignments_student_id_fkey(id, email, full_name, locale)
      `
      )
      .is('deleted_at', null)
      .in('status', ['not_started', 'in_progress'])
      .gte('due_date', startWindow.toISOString())
      // `due_date` has no hour, so the window is one day. Its end belongs to the
      // next run: with `lte` the same homework was reminded of on two days.
      .lt('due_date', endWindow.toISOString());

    if (error) {
      logCronError(
        'assignment-due-reminders',
        error instanceof Error ? error : new Error('Failed to fetch assignments')
      );
      return NextResponse.json(
        { success: false, error: 'Failed to fetch assignments' },
        { status: 200 }
      );
    }

    const assignments = await withoutEndedPairs(supabase, found);
    if (assignments.length === 0) {
      logCronComplete('assignment-due-reminders', Date.now() - startTime, {
        assignments_found: 0,
      });
      return NextResponse.json({
        success: true,
        message: 'No assignments to remind',
        count: 0,
      });
    }

    // No configured URL: a relative link, never a placeholder domain.
    const baseUrl = getConfiguredBaseUrl() ?? '';

    let queued = 0;
    let failed = 0;

    // Queue a reminder for each assignment
    for (const assignment of assignments) {
      try {
        const dueDate = new Date(assignment.due_date!);
        const dueDateFormatted = formatLongDate(
          dueDate,
          recipientLocale(assignment.student_profile?.locale)
        );

        const result = await queueNotification({
          type: 'assignment_due_reminder',
          recipientUserId: assignment.student_id,
          templateData: {
            studentName: assignment.student_profile?.full_name || 'Student',
            assignmentTitle: assignment.title,
            dueDate: dueDateFormatted,
            dueOn: assignment.due_date,
            assignmentDescription: assignment.description || undefined,
            assignmentLink: `${baseUrl}/dashboard/assignments/${assignment.id}`,
          },
          entityType: 'assignment',
          entityId: assignment.id,
          priority: 6,
        });
        if (!result.success) throw new Error(result.error ?? 'Failed to queue notification');

        queued++;
      } catch (notificationError) {
        logError(
          `Failed to queue reminder for assignment ${assignment.id}`,
          notificationError instanceof Error ? notificationError : new Error('Unknown error'),
          {
            assignment_id: assignment.id,
            student_id: assignment.student_id,
          }
        );
        failed++;
      }
    }

    const duration = Date.now() - startTime;

    logCronComplete('assignment-due-reminders', duration, {
      assignments_found: assignments.length,
      queued,
      failed,
    });

    return NextResponse.json({
      ...batchOutcome(failed, assignments.length, 'reminders were not queued'),
      queued,
      failed,
      total: assignments.length,
    });
  } catch (error) {
    logCronError(
      'assignment-due-reminders',
      error instanceof Error ? error : new Error('Unknown error')
    );

    return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 200 });
  }
}
