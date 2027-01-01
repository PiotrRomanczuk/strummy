import 'server-only';

import { z } from 'zod';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { isDemoMutationBlocked } from '@/lib/auth/test-account-guard';

const Id = z.string().uuid();
const Ids = z.object({ courseId: Id, targetId: Id });

export type TheoryActionFailure = { error: string };
export type TheoryActionCaller = { ids: z.infer<typeof Ids>; profileId: string };

export const THEORY_NOT_ALLOWED = 'Not allowed';
const INVALID_ID = 'Invalid id';

type TheoryRole = 'student' | 'staff';

async function authorizeCaller(
  role: TheoryRole
): Promise<{ profileId: string } | TheoryActionFailure> {
  const caller = await getUserWithRolesSSR();
  if (!caller.user || !caller.profileId) return { error: 'Not authenticated' };
  if (isDemoMutationBlocked(caller.isDevelopment)) return { error: THEORY_NOT_ALLOWED };
  const isAllowed = role === 'student' ? caller.isStudent : caller.isAdmin || caller.isTeacher;
  return isAllowed ? { profileId: caller.profileId } : { error: THEORY_NOT_ALLOWED };
}

/**
 * Who is calling a theory action, with the ids checked. Every mutating theory
 * action starts here or in `authorizeTheoryTarget`; what the caller may touch
 * is then decided in the database.
 */
export async function authorizeTheoryAction(
  courseId: unknown,
  targetId: unknown,
  role: TheoryRole
): Promise<TheoryActionCaller | TheoryActionFailure> {
  const caller = await authorizeCaller(role);
  if ('error' in caller) return caller;
  const parsed = Ids.safeParse({ courseId, targetId });
  if (!parsed.success) return { error: INVALID_ID };
  return { ids: parsed.data, profileId: caller.profileId };
}

/** The same for an action on one row whose course the database works out itself. */
export async function authorizeTheoryTarget(
  targetId: unknown,
  role: TheoryRole
): Promise<{ targetId: string; profileId: string } | TheoryActionFailure> {
  const caller = await authorizeCaller(role);
  if ('error' in caller) return caller;
  const parsed = Id.safeParse(targetId);
  if (!parsed.success) return { error: INVALID_ID };
  return { targetId: parsed.data, profileId: caller.profileId };
}
