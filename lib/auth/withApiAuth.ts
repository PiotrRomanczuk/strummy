import 'server-only';
import { NextResponse } from 'next/server';
import { unstable_rethrow } from 'next/navigation';
import { authenticateRequest } from '@/lib/auth/api-auth';
import {
  loadAuthedProfile,
  hasRole,
  type AuthedProfile,
  type Role,
} from '@/lib/auth/loadAuthedProfile';
import { isDemoMutationBlocked, TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { generateRequestId, logger, runWithRequestContext } from '@/lib/logger';
import { parseForceRemoteFromCookieHeader } from '@/lib/supabase/provider-preference';

export type WithApiAuthOptions = {
  /** One role, or a list of which the caller needs any one. An empty list admits nobody. */
  requiredRole?: Role | readonly Role[];
  /** Refuse demo accounts. Default: on for POST/PUT/PATCH/DELETE, off for GET/HEAD. */
  blockDemo?: boolean;
  /** Accept `Authorization: Bearer gcrm_…` API keys. Default: off (403). */
  allowApiKey?: boolean;
};

/** The caller, plus how they proved it: a cookie/JWT session or an API key. */
export type ApiAuthed = AuthedProfile & { via: 'api-key' | 'session' };

export type ApiAuthedHandler = (
  authed: ApiAuthed,
  request: Request
) => Promise<Response | NextResponse>;

type GateResult = { authed: ApiAuthed } | { refusal: NextResponse };

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * The gate every API route handler goes through.
 *
 * - Resolves a cookie session, a session JWT or an API key (`authenticateRequest`).
 *   An API key is refused with 403 unless the route sets `allowApiKey: true`.
 * - Loads the caller's Profile (roles + flags) once, memoized per request.
 * - 401 unauthenticated, or a deactivated Profile (also with a token or an API key
 *   issued before the deactivation) · 403 no Profile, missing role, API key not
 *   accepted, or a demo account on a mutating method (see `blockDemo`).
 * - Anything the gate or the handler throws becomes a logged 500
 *   `{ error: 'Internal server error' }`; Next's redirect/notFound errors pass through.
 *
 * Options go last, or before the handler — that order keeps the handler the last
 * argument, so adding options to an existing call changes one line.
 *
 * @example
 * export async function GET(request: Request) {
 *   return withApiAuth(request, async ({ user, roles, flags }) => NextResponse.json({ ok: true }));
 * }
 *
 * @example staff only, also callable with an API key
 * export async function POST(request: Request) {
 *   return withApiAuth(request, { requiredRole: ['admin', 'teacher'], allowApiKey: true }, handler);
 * }
 *
 * @example a POST that only reads: demo accounts may call it
 * export async function POST(request: Request) {
 *   return withApiAuth(request, { blockDemo: false }, handler);
 * }
 */
export function withApiAuth(
  request: Request,
  handler: ApiAuthedHandler,
  options?: WithApiAuthOptions
): Promise<Response | NextResponse>;
export function withApiAuth(
  request: Request,
  options: WithApiAuthOptions,
  handler: ApiAuthedHandler
): Promise<Response | NextResponse>;
export function withApiAuth(
  request: Request,
  first: ApiAuthedHandler | WithApiAuthOptions,
  second?: ApiAuthedHandler | WithApiAuthOptions
): Promise<Response | NextResponse> {
  const [handler, options] = splitArgs(first, second);
  const requestId = requestIdOf(request);

  return runWithRequestContext({ requestId }, async () => {
    try {
      const gate = await admit(request, options);
      if ('refusal' in gate) return gate.refusal;
      const { authed } = gate;
      // Enrich the request scope so every log line inside the handler carries userId + role.
      return await runWithRequestContext(
        { requestId, userId: authed.user.id, role: primaryRole(authed) },
        () => handler(authed, request)
      );
    } catch (error) {
      unstable_rethrow(error);
      logger.error('[withApiAuth] unhandled error', error, {
        method: request.method,
        path: new URL(request.url).pathname,
      });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

async function admit(request: Request, options: WithApiAuthOptions): Promise<GateResult> {
  const auth = await authenticateRequest(request);
  if (!auth.user) return refuse(auth.error || 'Unauthorized', auth.status);
  if (auth.via === 'api-key' && !options.allowApiKey) {
    return refuse('API keys are not accepted on this endpoint', 403);
  }

  const forceRemote = parseForceRemoteFromCookieHeader(request.headers.get('cookie'));
  const authed = await loadAuthedProfile(auth.user, { forceRemote });
  if (!authed) return refuse('Profile not found', 403);
  if (!authed.isActive) return refuse('Unauthorized', 401);
  if (!hasAnyRole(authed, options.requiredRole)) return refuse('Forbidden', 403);

  const blocksDemo = options.blockDemo ?? MUTATING_METHODS.has(request.method.toUpperCase());
  if (blocksDemo && isDemoMutationBlocked(authed.flags.isDevelopment)) {
    return refuse(TEST_ACCOUNT_MUTATION_ERROR, 403);
  }
  return { authed: { ...authed, via: auth.via ?? 'session' } };
}

function splitArgs(
  first: ApiAuthedHandler | WithApiAuthOptions,
  second?: ApiAuthedHandler | WithApiAuthOptions
): [ApiAuthedHandler, WithApiAuthOptions] {
  if (typeof first === 'function') return [first, typeof second === 'object' ? second : {}];
  if (typeof second === 'function') return [second, first];
  throw new TypeError('withApiAuth: a handler function is required');
}

function hasAnyRole(authed: AuthedProfile, required: WithApiAuthOptions['requiredRole']): boolean {
  if (required === undefined) return true;
  const roles: readonly Role[] = typeof required === 'string' ? [required] : required;
  return roles.some((role) => hasRole(authed.roles, role));
}

function refuse(error: string, status: number): GateResult {
  return { refusal: NextResponse.json({ error }, { status }) };
}

// Prefer a platform-provided request id (Vercel sets `x-vercel-id`; some setups
// use `x-request-id`); otherwise generate one.
function requestIdOf(request: Request): string {
  return (
    request.headers.get('x-request-id') ?? request.headers.get('x-vercel-id') ?? generateRequestId()
  );
}

function primaryRole(authed: AuthedProfile): string | undefined {
  if (authed.roles.isAdmin) return 'admin';
  if (authed.roles.isTeacher) return 'teacher';
  if (authed.roles.isStudent) return 'student';
  return undefined;
}
