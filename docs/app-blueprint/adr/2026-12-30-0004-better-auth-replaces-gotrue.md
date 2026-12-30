---
status: accepted
---

# Accounts and sessions move from GoTrue to better-auth; RLS stays the security boundary

**Date**: 2026-12-30
**Author**: Claude (from a planning session and a spike with Piotr)
**Scope**: Who signs a person in, where accounts and sessions are stored, and how the database learns who is asking. Not in scope: what a role may do (ADR-0001 stands unchanged).
**Relates to**: [ADR-0001](2026-05-09-0001-rls-is-the-security-boundary.md) (kept), [ADR-0002](2026-05-17-0002-shadow-students-in-the-lesson-system.md) (the invite path changes its sender, not its rules)

## Context

Sign-in, sign-up, invitations, password reset and sessions are handled today by GoTrue, the auth server of the Supabase stack. The application talks to it through `supabase.auth.*`.

Four recurring problems come from that server rather than from our code:

1. Its configuration lives in the container. A stack restart rebuilds the container and drops every setting made outside `config.toml`, without an error.
2. It fetches the mail templates over HTTP from the application. A failed fetch fails the send.
3. Its sign-in limits count by an address the server cannot see correctly behind the proxy.
4. An invited account gets a password hash when the link is opened, so "password not set yet" has to be tracked in metadata.

The coupling in application code is small: about 46 direct `auth.getUser` calls and 13 administrative call sites; everything else goes through `getUserWithRolesSSR` and `withApiAuth`. The coupling in the database is large: every policy and role helper reads `auth.uid()`.

## Options considered

| Option                                                | What changes                                                                                                                                                                                     | Verdict                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| **A. Replace GoTrue only**                            | better-auth owns accounts and sessions. The application issues a short-lived token in the format the Supabase stack already accepts, so `auth.uid()`, the helpers and every policy keep working. | **Chosen**                                                                           |
| B. better-auth and direct database access outside RLS | Authorization moves into application code: 233 data-access files and 290 RLS suites are rewritten.                                                                                               | Rejected: contradicts ADR-0001.                                                      |
| C. Keep GoTrue                                        | Fix the four problems one by one.                                                                                                                                                                | Rejected: each fix works around the server; the configuration loss on restart stays. |

## Decision

Option A.

1. **Account ids do not change.** A better-auth account has the id the same person has today, so `profiles.user_id`, API keys and storage paths stay valid.
2. **The database still decides.** For every request that reads or writes data, the application issues a token valid for a few minutes with `sub` = account id and `role` = `authenticated`. PostgREST, Realtime and Storage accept it as they accept a GoTrue token. No policy is rewritten.
3. **better-auth tables live in their own schema**, readable by the service role only, created by a migration in `supabase/migrations/`.
4. **better-auth reaches the database through PostgREST** (an adapter with the service key), because the deployed application has no direct Postgres connection. The adapter has no transactions; guarantees that need one (a profile for every account, the sign-up gate, the last active admin) stay in database triggers.
5. **Password hashes are copied as they are**; people keep their passwords. Sessions are not copied: everyone signs in once after the switch.
6. **The application sends auth mail** (reset, confirmation, invitation, address change) through the notification pipeline. Templates are no longer fetched by another server.
7. **An invited account has no password** until the person sets one. "Password pending" is the absence of a password, not a metadata flag.
8. **No Google sign-in.** It is not in the code today and will not be added (owner decision 2026-12-30). The auth server's Google provider is still switched on in the stack configuration; switching it off is a separate task and does not wait for this migration. The Google Calendar connection is a separate OAuth flow and stays.
9. **GoTrue stays enabled in `config.toml`, unused.** A fresh database cannot be built without it: the baseline migration needs objects that GoTrue creates.

## How it lands

In phases, each a small PR into `dev`:

1. A seam: `lib/auth/session.ts`, `lib/auth/accounts.ts`, `lib/auth/browser-session.ts` and a test helper for accounts, all still implemented on GoTrue. Pure refactor.
2. Database, additive only: the new schema, an idempotent copy of accounts, triggers on the new table.
3. The better-auth implementation of the seam behind the switch `AUTH_BACKEND`.
4. Flows one by one, each with tests and a manual test report.
5. Test harness and seeds.
6. Release with the switch.
7. Clean-up in a separate release (it contains destructive migrations, which wait for the owner).

## Consequences

- The Supabase type `User` stops at the seam; the rest of the code sees `SessionUser` and `Account`.
- The browser client must hand each refreshed token to Realtime explicitly (`realtime.setAuth`); passing it as `accessToken` is not enough.
- The key that signs the token is as sensitive as the service key and lives in the same place.
- A client that sends a GoTrue session token as a bearer stops working at the switch. API keys are unaffected.
- A password changed between the copy of accounts and the switch would be lost; the copy is repeated right before the release.
- Tests create and delete accounts through one helper, so the switch does not touch 180 test files.

## Verified by a spike (2026-12-30)

On a throwaway local stack: sign-up, sign-in, wrong password, session and sign-out through the adapter; a copied account signs in with its old password; the application's token is accepted by PostgREST, Realtime and Storage; RLS isolates two accounts; an expired token is refused; all of it also with the GoTrue container stopped.

Not covered by the spike: running inside Next.js and `proxy.ts`, mail, invitations, account ban, sign-in limits, a failure in the middle of a sign-up.
