import 'server-only';

import { z } from 'zod';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { isDemoMutationBlocked } from '@/lib/auth/test-account-guard';

const Ids = z.object({ courseId: z.string().uuid(), targetId: z.string().uuid() });

export type TheoryActionFailure = { error: string };
export type TheoryActionCaller = { ids: z.infer<typeof Ids>; profileId: string };

export const THEORY_NOT_ALLOWED = 'Not allowed';

/**
 * Who is calling a theory action, with the ids checked. Every mutating theory
 * action starts here; what the caller may touch is then decided in the database.
 */
export async function authorizeTheoryAction(
  courseId: unknown,
  targetId: unknown,
  role: 'student' | 'staff'
): Promise<TheoryActionCaller | TheoryActionFailure> {
  const caller = await getUserWithRolesSSR();
  if (!caller.user || !caller.profileId) return { error: 'Not authenticated' };
  if (isDemoMutationBlocked(caller.isDevelopment)) return { error: THEORY_NOT_ALLOWED };
  const isAllowed = role === 'student' ? caller.isStudent : caller.isAdmin || caller.isTeacher;
  if (!isAllowed) return { error: THEORY_NOT_ALLOWED };
  const parsed = Ids.safeParse({ courseId, targetId });
  if (!parsed.success) return { error: 'Invalid id' };
  return { ids: parsed.data, profileId: caller.profileId };
}
