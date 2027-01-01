'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { DELETION_REQUESTS_PATH } from '@/lib/auth/account-deletion.constants';
import { ACTION_FORBIDDEN, ACTION_UNAUTHORIZED, runAction } from '@/lib/auth/action-auth';
import { anonymizeProfile } from '@/lib/services/account-anonymize';
import { CHECKLIST_KEYS } from '@/lib/services/account-deletion-checklist';
import { saveChecklist } from '@/lib/services/account-deletion-outcome';
import type {
  CarryOutError,
  CarryOutResult,
  ChecklistError,
  DeletionOutcome,
} from '@/lib/services/account-deletion.types';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const InputSchema = z.object({ profileId: z.string().uuid() });
const ChecklistSchema = z.object({
  profileId: z.string().uuid(),
  change: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('tick'), key: z.enum(CHECKLIST_KEYS), isChecked: z.boolean() }),
    z.object({ kind: z.literal('finish') }),
  ]),
});

const deniedKey = (error: string): { error: 'unauthorized' | 'forbidden' | 'demo' } => ({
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
 * kind of person and a repeat are decided by the database itself, so a
 * request that is not due is refused there and nothing changes. The outcome
 * is stored with the anonymisation (account_deletion_outcomes), and a repeat
 * returns it.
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
    { name: 'carryOutDeletionRequest', roles: ['admin'], write: true },
    async (caller) => {
      // Service role, after the admin check above: the function is granted to
      // service_role only (it deletes the auth account and writes across
      // every table), so the admin's own session cannot call it. The admin's
      // profile id goes in as the record's "carried out by".
      const outcome = await anonymizeProfile(createAdminClient(), profileId, caller.profileId);
      if ('result' in outcome) {
        revalidatePath(DELETION_REQUESTS_PATH);
        revalidatePath('/dashboard/users');
      }
      return outcome;
    },
    deniedKey
  );
}

/**
 * Admin only: save ONE checklist change, a tick (key, isChecked) or `finish`
 * (closes the checklist once every item is ticked). The server merges it into
 * the stored row, so a stale screen or a second admin cannot wipe earlier
 * ticks; a row changed meanwhile answers `failed`. Runs on the admin's own
 * session: the table's policy and column grant decide it, no service role.
 */
export async function updateDeletionChecklist(
  input: unknown
): Promise<{ outcome: DeletionOutcome } | { error: ChecklistError }> {
  const parsed = ChecklistSchema.safeParse(input);
  if (!parsed.success) return { error: 'invalid' };
  const { profileId, change } = parsed.data;
  return runAction(
    { name: 'updateDeletionChecklist', roles: ['admin'], write: true },
    async () => {
      const saved = await saveChecklist(createClient, profileId, change);
      // The list carries each done request's record: keep it fresh for a reopen.
      if ('outcome' in saved) revalidatePath(DELETION_REQUESTS_PATH);
      return saved;
    },
    deniedKey
  );
}
