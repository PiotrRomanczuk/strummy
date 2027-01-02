import 'server-only';
import type { SessionUser } from '@/lib/auth/session-user';
import { hasRole, loadAuthedProfile } from '@/lib/auth/loadAuthedProfile';

/**
 * Connecting a Google account (calendar sync) is a studio-operator tool: the
 * settings and calendar pages offer it to teachers and admins only. The
 * consent start (/api/auth/google) and the callback (/api/oauth2/callback)
 * apply the same rule, so a student account cannot store Google tokens by
 * opening those URLs directly.
 */
export async function canConnectGoogle(user: SessionUser): Promise<boolean> {
  const profile = await loadAuthedProfile(user);
  if (!profile?.isActive) return false;
  return hasRole(profile.roles, 'admin') || hasRole(profile.roles, 'teacher');
}
