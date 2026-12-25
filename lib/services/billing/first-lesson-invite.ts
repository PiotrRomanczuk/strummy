import 'server-only';

import { logInviteFailed, logInviteSent } from '@/lib/auth/auth-event-logger';
import { dispatchInvite } from '@/lib/auth/invite-delivery';
import { inviteMetadataFor } from '@/lib/auth/invite-metadata';
import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import { appBaseUrl } from '@/lib/config/app-base-url';
import { createLogger } from '@/lib/logger';
import type { createAdminClient } from '@/lib/supabase/admin';
import { FIRST_LESSON } from '@/schemas/BillingSchema';

const log = createLogger('first-lesson-invite');

type AdminClient = ReturnType<typeof createAdminClient>;

const COLUMNS = `id, student_id,
  student:profiles!package_purchases_student_id_fkey(is_shadow, is_active, email, invite_email, parent_id),
  teacher:profiles!package_purchases_teacher_id_fkey(user_id)`;

/**
 * Who the paid first lesson invites. Null for a package, for a child (their
 * parent has the account), and for whoever has an account or no address.
 */
async function findInvitee(admin: AdminClient, purchaseId: string) {
  const { data, error } = await admin
    .from('package_purchases')
    .select(COLUMNS)
    .eq('id', purchaseId)
    .eq('kind', FIRST_LESSON)
    .maybeSingle();
  if (error) throw error;
  if (!data?.student?.is_shadow || !data.student.is_active || data.student.parent_id) return null;
  const address = shadowInviteAddress(data.student);
  const inviterId = data.teacher?.user_id;
  return address && inviterId ? { studentId: data.student_id, address, inviterId } : null;
}

/**
 * The first lesson was paid: invite the student to Strummy, without a click
 * (OpenProject #2708). The invitation claims the shadow profile, so a second
 * report of the same payment finds an account and sends nothing.
 *
 * It never throws: the payment is recorded whatever happens to the mail. A
 * student it did not reach stays first on the teacher's "no account yet" card.
 */
export async function inviteAfterFirstLesson(
  admin: AdminClient,
  purchaseId: string
): Promise<void> {
  try {
    const invitee = await findInvitee(admin, purchaseId);
    if (!invitee) return;
    const { studentId, address, inviterId } = invitee;
    const metadata = await inviteMetadataFor(admin, inviterId);
    const failure = await dispatchInvite(admin, address, 'invite', appBaseUrl(), metadata);
    if (failure) {
      log.error('Invitation after the first payment not sent', { studentId, ...failure });
      await logInviteFailed(address, inviterId, failure.message);
      return;
    }
    await logInviteSent(address, inviterId, studentId);
  } catch (error) {
    log.error('Invitation after the first payment not sent', { purchaseId, error });
  }
}
