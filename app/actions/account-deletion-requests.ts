'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { DELETION_REQUESTS_PATH } from '@/lib/auth/account-deletion.constants';
import { ACTION_FORBIDDEN, ACTION_UNAUTHORIZED, runAction } from '@/lib/auth/action-auth';
import { anonymizeProfile } from '@/lib/services/account-anonymize';
import type { CarryOutError, CarryOutResult } from '@/lib/services/account-deletion.types';
import { createAdminClient } from '@/lib/supabase/admin';

const InputSchema = z.object({ profileId: z.string().uuid() });

const deniedKey = (error: string): { error: CarryOutError } => ({
  error:
    error === ACTION_UNAUTHORIZED
      ? 'unauthorized'
      : error === ACTION_FORBIDDEN
        ? 'forbidden'
        : 'demo',
});

/**
 * Admin only: carry out one account-deletion request (OpenProject #1882, D1).
 * Irreversible; the screen asks for a typed confirmation first. The term, the
 * kind of person and a repeat are decided by `anonymize_account` itself, so
 * a request that is not due is refused there and nothing changes.
 *
 * Failures are fixed keys (`CarryOutError`), never database text.
 */
export async function carryOutDeletionRequest(
  input: unknown
): Promise<{ result: CarryOutResult } | { error: CarryOutError }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) return { error: 'invalid' };
  const { profileId } = parsed.data;
  return runAction(
    { roles: ['admin'], write: true },
    async () => {
      // Service role, after the admin check above: anonymize_account is
      // granted to service_role only (it deletes the auth account and writes
      // across every table), so the admin's own session cannot call it.
      const outcome = await anonymizeProfile(createAdminClient(), profileId);
      if ('result' in outcome) {
        revalidatePath(DELETION_REQUESTS_PATH);
        revalidatePath('/dashboard/users');
      }
      return outcome;
    },
    deniedKey
  );
}
