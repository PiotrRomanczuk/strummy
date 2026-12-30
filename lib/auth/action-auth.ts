import 'server-only';
import type { SessionUser } from '@/lib/auth/session-user';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { hasRole, type Role } from '@/lib/auth/loadAuthedProfile';
import { isDemoMutationBlocked, TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  logActionCall,
  logActionRefusal,
  type ActionOutcome,
  type Refusal,
} from '@/lib/auth/access-log';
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
  /** The action's own name, for the logs: which door was tried. */
  name?: string;
  /** The action also serves visitors, so a missing session is not worth a warning. */
  allowsVisitors?: boolean;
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
 * replaces: session and profile, the demo block for writes, then roles. A
 * refusal writes a throttled line to `system_logs` (`access-log.ts`).
 */
export async function authorizeAction(options: ActionAuthOptions = {}): Promise<ActionAuthResult> {
  const { user, profileId, isAdmin, isTeacher, isStudent, isParent, isDevelopment } =
    await getUserWithRolesSSR();
  const refuse = async (error: string, status: 401 | 403, why: Refusal) => {
    await logActionRefusal(options.name ?? 'unnamed', status, why);
    return { error };
  };
  if (!user || !profileId) {
    if (options.allowsVisitors) return { error: ACTION_UNAUTHORIZED };
    return refuse(ACTION_UNAUTHORIZED, 401, { reason: user ? 'no-profile' : 'unauthenticated' });
  }

  const caller = { user, profileId, isAdmin, isTeacher, isStudent, isParent, isDevelopment };
  if (options.write && isDemoMutationBlocked(isDevelopment)) {
    return refuse(TEST_ACCOUNT_MUTATION_ERROR, 403, { reason: 'demo-write', profileId });
  }
  if (options.roles && !options.roles.some((role) => holdsRole(caller, role))) {
    return refuse(ACTION_FORBIDDEN, 403, { reason: 'role', profileId });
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

/** Actions report a failure as `{ error }` or `{ success: false }` instead of throwing (rule 7). */
const isFailure = (result: unknown) => {
  if (typeof result !== 'object' || result === null) return false;
  const { error, success } = result as { error?: unknown; success?: unknown };
  return Boolean(error) || success === false;
};

/** Next's redirect() and notFound() leave an action by throwing; neither is a failure. */
const isNextControlFlow = (error: unknown) =>
  String((error as { digest?: unknown } | null)?.digest).startsWith('NEXT_');

const toDenied = (error: string): ActionDenied => ({ error });

/**
 * {@link authorizeAction}, then `body` inside a request-scoped log context
 * (`requestId`, `userId`, `profileId`, `role`), and one info line with the
 * outcome and the time it took. A refusal returns `{ error }`, or what
 * `onDenied` builds for callers that expect another shape. Errors thrown by
 * `body` (Next's `redirect()` included) pass through untouched.
 */
export async function runAction<T, D = ActionDenied>(
  options: ActionAuthOptions,
  body: (caller: ActionCaller) => Promise<T>,
  // Without a mapper D stays ActionDenied: exactly what `toDenied` builds.
  onDenied = toDenied as (error: string) => D
): Promise<T | D> {
  const startedAt = Date.now();
  const done = (outcome: ActionOutcome) =>
    logActionCall(options.name ?? 'unnamed', outcome, startedAt);

  const auth = await authorizeAction(options);
  if ('error' in auth) {
    done('denied');
    return onDenied(auth.error);
  }

  const { caller } = auth;
  const context = {
    requestId: generateRequestId(),
    userId: caller.user.id,
    profileId: caller.profileId,
    role: logRole(caller),
  };
  return runWithRequestContext(context, async () => {
    try {
      const result = await body(caller);
      done(isFailure(result) ? 'error' : 'ok');
      return result;
    } catch (error) {
      done(isNextControlFlow(error) ? 'redirect' : 'error');
      throw error;
    }
  });
}
