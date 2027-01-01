import 'server-only';
import type { User } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { toSessionUser, type SessionUser } from '@/lib/auth/session-user';

/**
 * Operations on other people's sign-in accounts: find, create, invite, block.
 * Outside tests nothing else in `app/` or `lib/` calls the auth server's admin
 * API, so the auth server can be replaced in one place (ADR-0004).
 *
 * Every function here uses the service role and checks NOBODY: the caller must
 * have established the signed-in person's role and scope first. Ids are account
 * ids (`profiles.user_id`), never `profiles.id`.
 *
 * A refusal or an unreachable server comes back as `error`; an id that is not a
 * UUID, or missing configuration, throws.
 */

/**
 * Why the auth server refused. Meant for the log. Some callers
 * still show `message` to a person (invitations); do not add new ones.
 */
export interface AccountError {
  message: string;
  status?: number;
  code?: string;
}

/** Another person's account, in the shape the application knows. */
export interface Account extends SessionUser {
  lastSignInAt?: string;
}

/** The auth server's own full record, for the admin page that shows all of it. */
export type AccountRecord = User;

type Failure = { error: AccountError | null };
type WithId = Failure & { accountId: string | null };

const BAN_FOREVER = '876000h'; // ~100 years; the auth server has no "forever"
const SEARCH_PAGES = 5;
const SEARCH_PAGE_SIZE = 100;

const adminApi = () => createAdminClient().auth.admin;

/** Everything the auth server returns about an account, without password hash or tokens. */
export async function readAccountRecord(
  accountId: string
): Promise<Failure & { record: AccountRecord | null }> {
  const { data, error } = await adminApi().getUserById(accountId);
  return { record: error ? null : data.user, error };
}

export async function findAccountById(
  accountId: string
): Promise<Failure & { account: Account | null }> {
  const { record, error } = await readAccountRecord(accountId);
  if (!record) return { account: null, error };
  return {
    account: { ...toSessionUser(record), lastSignInAt: record.last_sign_in_at },
    error: null,
  };
}

/** Looks through the first 500 accounts only: the admin API has no search by address. */
export async function findAccountIdByEmail(email: string): Promise<string | null> {
  for (let page = 1; page <= SEARCH_PAGES; page++) {
    const { data, error } = await adminApi().listUsers({ page, perPage: SEARCH_PAGE_SIZE });
    if (error || !data.users?.length) return null;
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
  }
  return null;
}

/** A new account with a confirmed address and no password; sends no mail. */
export async function createAccount(
  email: string,
  metadata: Record<string, unknown>
): Promise<WithId> {
  const { data, error } = await adminApi().createUser({
    email,
    email_confirm: true,
    user_metadata: metadata,
  });
  return { accountId: data.user?.id ?? null, error };
}

/** The account behind a one-time sign-in link, created when the address has none; sends no mail. */
export async function createSignInLink(
  email: string,
  metadata: Record<string, unknown>
): Promise<WithId & { emailVerified: boolean }> {
  const { data, error } = await adminApi().generateLink({
    type: 'magiclink',
    email,
    options: { data: metadata },
  });
  return {
    accountId: data.user?.id ?? null,
    emailVerified: Boolean(data.user?.email_confirmed_at),
    error,
  };
}

/** Creates the account and mails an invitation. Refused for an address that is confirmed already. */
export async function inviteAccount(
  email: string,
  options: { redirectTo: string; metadata?: Record<string, unknown> }
): Promise<WithId> {
  const { data, error } = await adminApi().inviteUserByEmail(email, {
    redirectTo: options.redirectTo,
    data: options.metadata,
  });
  return { accountId: data.user?.id ?? null, error };
}

/**
 * Mails a set-your-password link to an existing account. The link carries the
 * session itself, so it works in any browser, not only in the one that asked.
 * An address without an account gets no mail and is not reported as an error.
 */
export async function sendPasswordLink(email: string, redirectTo: string): Promise<Failure> {
  const { error } = await createAdminClient().auth.resetPasswordForEmail(email, { redirectTo });
  return { error };
}

/** Blocks or unblocks signing in. */
export async function setAccountBan(accountId: string, isBanned: boolean): Promise<Failure> {
  const { error } = await adminApi().updateUserById(accountId, {
    ban_duration: isBanned ? BAN_FOREVER : 'none',
  });
  return { error };
}

export async function confirmAccountEmail(accountId: string): Promise<Failure> {
  const { error } = await adminApi().updateUserById(accountId, { email_confirm: true });
  return { error };
}

/** Merges `metadata` into what the account carries; keys it does not name stay. */
export async function updateAccountMetadata(
  accountId: string,
  metadata: Record<string, unknown>
): Promise<Failure> {
  const { error } = await adminApi().updateUserById(accountId, { user_metadata: metadata });
  return { error };
}
