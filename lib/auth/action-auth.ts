import 'server-only';
import type { SessionUser } from '@/lib/auth/session-user';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { hasRole, type Role } from '@/lib/auth/loadAuthedProfile';
import { isDemoMutationBlocked, TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import type { ActionDenied } from '@/lib/api/action-result';
import { generateRequestId, runWithRequestContext } from '@/lib/logger';

// The gate for server actions, as `withApiAuth` is for route handlers. A plain
// module, NOT `'use server'`: exported from an action file these helpers would
// become endpoints anyone could call.

/** No session, or a session whose account has no profile row. */
export const ACTION_UNAUTHORIZED = 'Unauthorized';
/** Signed in, but holding none of the roles the action asked for. */
export const ACTION_FORBIDDEN = 'Forbidden';

/** `parent` is a profile flag, not a role column. */
export type ActionRole = Role | 'parent';

export type ActionCaller = {
  user: SessionUser;
  /** `profiles.id`, the id every domain FK uses. `user.id` is the auth id. */
  profileId: string;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isParent: boolean;
  isDevelopment: boolean;
};

export type ActionAuthOptions = {
  /** The caller needs at least one. Omitted: any signed-in profile. Empty: nobody. */
  roles?: readonly ActionRole[];
  /** The action writes, so demo accounts are refused (unless DEMO_WRITES_ENABLED). */
  write?: boolean;
};

export type { ActionDenied };
export type ActionAuthResult = { caller: ActionCaller } | ActionDenied;

const holdsRole = (caller: ActionCaller, role: ActionRole) =>
  role === 'parent' ? caller.isParent : hasRole(caller, role);

/**
 * Who is calling, and may they? Same order as the hand-written guards it
 * replaces: session and profile, the demo block for writes, then roles.
 */
export async function authorizeAction(options: ActionAuthOptions = {}): Promise<ActionAuthResult> {
  const { user, profileId, isAdmin, isTeacher, isStudent, isParent, isDevelopment } =
    await getUserWithRolesSSR();
  if (!user || !profileId) return { error: ACTION_UNAUTHORIZED };

  const caller = { user, profileId, isAdmin, isTeacher, isStudent, isParent, isDevelopment };
  if (options.write && isDemoMutationBlocked(isDevelopment)) {
    return { error: TEST_ACCOUNT_MUTATION_ERROR };
  }
  if (options.roles && !options.roles.some((role) => holdsRole(caller, role))) {
    return { error: ACTION_FORBIDDEN };
  }
  return { caller };
}

/** The texts a throwing action has always used for its two refusals. */
export type ActionRefusalTexts = { unauthorized: string; forbidden: string };

/**
 * {@link authorizeAction} for actions that throw on refusal instead of
 * returning `{ error }`: the caller, or an `Error` with the action's own text.
 * The demo block (`write`) throws its standard text.
 */
export async function requireActionCaller(
  options: ActionAuthOptions,
  texts: ActionRefusalTexts
): Promise<ActionCaller> {
  const auth = await authorizeAction(options);
  if (!('error' in auth)) return auth.caller;
  if (auth.error === ACTION_UNAUTHORIZED) throw new Error(texts.unauthorized);
  if (auth.error === ACTION_FORBIDDEN) throw new Error(texts.forbidden);
  throw new Error(auth.error);
}

const ROLE_ORDER = ['admin', 'teacher', 'student', 'parent'] as const;
/** The strongest role the caller holds, for the log context. */
const logRole = (caller: ActionCaller) => ROLE_ORDER.find((role) => holdsRole(caller, role));

const toDenied = (error: string): ActionDenied => ({ error });

/**
 * {@link authorizeAction}, then `body` inside a request-scoped log context
 * (`requestId`, `userId`, `role`). A refusal returns `{ error }`, or what
 * `onDenied` builds for callers that expect another shape. Errors thrown by
 * `body` (Next's `redirect()` included) pass through untouched.
 */
export async function runAction<T, D = ActionDenied>(
  options: ActionAuthOptions,
  body: (caller: ActionCaller) => Promise<T>,
  // Without a mapper D stays ActionDenied: exactly what `toDenied` builds.
  onDenied = toDenied as (error: string) => D
): Promise<T | D> {
  const auth = await authorizeAction(options);
  if ('error' in auth) return onDenied(auth.error);

  const { caller } = auth;
  const context = { requestId: generateRequestId(), userId: caller.user.id, role: logRole(caller) };
  return runWithRequestContext(context, () => body(caller));
}
