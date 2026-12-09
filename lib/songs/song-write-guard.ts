import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import type { SongFormErrorCode } from '@/schemas/SongFormSchema';

/**
 * Who may write to the song catalogue: a signed-in teacher or admin whose
 * account is not a read-only demo. Returns the refusal code, or null.
 * Checked before validation: a refused caller is refused whatever it sends.
 */
export async function songWriteRefusal(): Promise<SongFormErrorCode | null> {
  const { user, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  if (!user || !(isAdmin || isTeacher)) return 'forbidden';
  if (isDemoMutationBlocked(isDevelopment)) return 'demo_blocked';
  return null;
}
