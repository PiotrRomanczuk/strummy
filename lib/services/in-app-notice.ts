import 'server-only';

import { createLogger } from '@/lib/logger';
import { createInAppNotification } from '@/lib/services/in-app-notification-service';
import {
  generateInAppContent,
  getPriorityForType,
} from '@/lib/services/notification-in-app-content';
import { acceptsNotification } from '@/lib/services/notification-service';
import { createClient } from '@/lib/supabase/server';
import type { NotificationType } from '@/types/notifications';

const log = createLogger('in-app-notice');

type Notice = {
  type: NotificationType;
  recipientId: string;
  entity: { type: string; id: string };
  values: Record<string, unknown>;
};

/**
 * One notice in the app only, never by e-mail, so it does not go through the
 * mail pipeline. Nothing is written for a closed account or a switched-off type.
 *
 * Call it only after the database accepted the write it is about. The row is
 * inserted by `createInAppNotification`, which uses the admin client because
 * nobody may insert notices for another person.
 */
export async function sendInAppNotice({ type, recipientId, entity, values }: Notice) {
  if (!(await acceptsNotification(recipientId, type))) return;
  await createInAppNotification({
    type,
    recipientUserId: recipientId,
    ...generateInAppContent(type, values),
    entityType: entity.type,
    entityId: entity.id,
    priority: getPriorityForType(type),
  });
}

/**
 * The teachers who teach the signed-in student now, read with the student's own
 * session. A link outlives a teacher's deactivated account, so the account is
 * checked too. A failed lookup is logged and answers "nobody".
 */
export async function activeTeachersOf(studentId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teacher_students')
    .select('teacher_id')
    .eq('student_id', studentId);
  const linked = (data ?? []).map((row) => row.teacher_id).filter((id) => id !== null);
  const active = await supabase
    .from('profiles')
    .select('id')
    .in('id', linked)
    .eq('is_active', true)
    .is('deleted_at', null)
    .or('is_teacher.eq.true,is_admin.eq.true');
  const failure = error ?? active.error;
  if (failure) log.error('teacher lookup for a notice failed', { code: failure.code });
  return (active.data ?? []).map((teacher) => teacher.id);
}

/** The signed-in person's own name, for the text of a notice. */
export async function ownName(profileId: string): Promise<string | undefined> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', profileId)
    .maybeSingle();
  return data?.full_name ?? undefined;
}
