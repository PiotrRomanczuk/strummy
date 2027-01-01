import 'server-only';

import {
  ACTION_FORBIDDEN,
  ACTION_UNAUTHORIZED,
  authorizeAction,
  type ActionAuthOptions,
  type ActionCaller,
} from '@/lib/auth/action-auth';
import type { AssignmentActionError } from '@/lib/services/assignment-action-errors';

/** A refusal from {@link authorizeAction} as an assignment action code. */
export function assignmentDenialCode(error: string): AssignmentActionError {
  if (error === ACTION_UNAUTHORIZED) return 'unauthorized';
  if (error === ACTION_FORBIDDEN) return 'forbidden';
  return 'demo_blocked';
}

/** {@link authorizeAction} with the refusal already turned into a code. */
export async function authorizeAssignmentAction(
  options: ActionAuthOptions
): Promise<{ caller: ActionCaller } | { error: AssignmentActionError }> {
  const auth = await authorizeAction(options);
  return 'error' in auth ? { error: assignmentDenialCode(auth.error) } : auth;
}
