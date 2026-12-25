import type { createAdminClient } from '@/lib/supabase/admin';
import type { NotificationType } from '@/types/notifications';

export type AdminClient = ReturnType<typeof createAdminClient>;

/** One thing to tell one person about one sale. */
export type BillingNotice = {
  type: NotificationType;
  recipientUserId: string;
  purchaseId: string;
  teacher_id: string;
  student_id: string;
  templateData: Record<string, unknown>;
};

/**
 * How far back a run looks. Long enough for a missed day or two; short enough
 * that switching billing on, or moving its start, writes to nobody about the past.
 */
export const LOOK_BACK_DAYS = 3;
