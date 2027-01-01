# Strummy — backend standards

**Date**: 2026-12-07
**Scope**: route handlers and Server Actions, identity and authorization, the database, services / errors / logging, integrations and background jobs, tests and CI.
**Companion**: the short operational form for agents is `.claude/rules/backend.md`. Structural rules (modules, naming, layers) are in `.claude/rules/structure.md`, database pipeline rules in `.claude/rules/migrations.md`.

This document describes the target state and the tools that get a change there. Every rule says what to use and how a violation is caught. Where a gate does not exist yet it says **planned gate** (an automatic check that should be added, ratcheted like the existing `check:structure` baselines) or **by review**. A helper marked _(landing in PR #N)_ is in an open pull request and not yet on `dev`; until it lands, use the pattern the rule describes and do not copy it into a second place.

The standard follows two principles from `structure.md`: **a rule with no consequence is decoration** (rule 32), and **delete before you design** — prefer the existing helper over a new abstraction.

## 1. Entry: routes and Server Actions

**1. One gate for routes.** Every user-facing handler in `app/api` starts with `withApiAuth(request, handler, { requiredRole })`. The required role is an option of the gate, never an `if` inside the handler. Cron routes use `verifyCronSecret`; public webhooks verify their own signature or secret before reading the body.
Use: `lib/auth/withApiAuth.ts` (`requiredRole` today; `blockDemo`, `allowApiKey` options _landing in PR #1317_), `lib/auth/cron-auth.ts`.
Enforced: `check:structure` C9 (cron routes), C8 (webhooks), C15 (try/catch); a check that every route has an auth wrapper or a listed exception — **planned gate**.

**2. A Server Action is a public endpoint.** Every exported function of a `'use server'` file establishes its own caller (`getUserWithRolesSSR()`, or `authorizeAction` _landing in PR #1319_), checks the role, and checks the caller's right to the specific rows. Helpers are not exported from such a file.
Use: `lib/getUserWithRolesSSR.ts`, `lib/auth/action-auth.ts` _(landing in PR #1319)_.
Enforced: by review; **planned gate** (exported function of a `'use server'` file without an auth call).

**3. Input goes through Zod.** Request body, query string, path parameters (including `[id]`) and Server Action arguments pass a `safeParse` of a schema from `/schemas`. A route-param id is validated before it reaches a query.
Use: `/schemas`, `lib/api/validate-id.ts` (`parseId`), `safeParse` in `lib/api/errors.ts`.
Enforced: `check:structure` C16 reports mutation routes without Zod (report level).

**4. One error shape.** A failure is `{ error: string }` with an HTTP status; 401 means no identity, 403 means no permission, 400/422 invalid input. Validation details live in one fixed field.
Use: `lib/api/errors.ts`; `apiErrorResponse` and `validationErrorResponse` _(landing in PR #1315)_.
Enforced: by review.

**5. A raw error never leaves the server.** `error.message` from the database or an external API goes to the logger; the client gets a fixed text from a map. Postgres error codes are named constants, not string literals.
Use: `mapSupabaseError` in `lib/api/errors.ts`; `dbErrorResponse` and `lib/api/pg-error-codes.ts` _(landing in PR #1315)_.
Enforced: **planned gate** (`error.message` inside a response body).

**6. Name the resource, never `data`.** A success body is `{ <resource>: … }`; lists use `listResponse` with `pagination`; `limit` has an upper bound.
Use: `lib/api/response.ts` (`listResponse`, `createListResponse`).
Enforced: by review; **planned gate** (`data:` key in `NextResponse.json` and Action returns).

**7. A Server Action returns a union, not an exception.** The result is `{ <result> } | { error }`; `throw` is for reads that feed Server Components.
Use: `runAction` _(landing in PR #1319)_.
Enforced: `check:structure` C17 (report level).

**8. Demo accounts cannot mutate.** Every mutating route and action blocks demo and development accounts through the shared guard, preferably inside the gate of rule 1.
Use: `lib/auth/test-account-guard.ts` (`guardTestAccountMutation`, `assertNotTestAccount`); the `blockDemo` option of `withApiAuth` _(landing in PR #1317)_.
Enforced: by review; **planned gate**.

**9. Rate-limit what has no session.** Sign-in and other pre-session operations, AI calls and public routes are limited. The database-backed limiter is the one that works across serverless instances; the AI limiter is per instance.
Use: `lib/auth/rate-limiter.ts` (`checkAuthRateLimit`), `lib/ai/rate-limiter.ts`.
Enforced: by review.

**10. An API key has a scope.** A `Bearer gcrm_…` key works only on routes explicitly marked as external, and carries the least role that route needs.
Use: the `allowApiKey` option _(landing in PR #1317)_; `authenticateRequest` in `lib/auth/api-auth.ts`.
Enforced: by review; **planned gate** (list of external routes versus keys).

## 2. Authorization

**11. RLS is the boundary** (ADR-0001). Code reads and writes with the session client and does not repeat RLS predicates as filters; an app-side check is for a readable 403, never for enforcement.
Use: `lib/supabase/server.ts`.
Enforced: RLS suites (`npm run test:rls`); by review.

**12. The admin client only after your own check.** `createAdminClient` bypasses RLS. Take it only after verifying the caller's role **and scope** (their own rows, their own students), with a comment saying why the session client is not enough. A module that uses it starts with `import 'server-only'`.
Use: `lib/supabase/admin.ts`, rule 13 for scope.
Enforced: by review; **planned gate** (admin client in a file without `server-only`; import outside `lib/`, `app/api`, server actions).

**13. One teacher–student relation.** "Teaches" is an active `teacher_student_links` row. Application code asks the database with the same function the policies use and does not re-implement it.
Use: `lib/access/teacher-student-check.ts` (`teachesStudent`, over `teacher_teaches_student()`).
A link is started by a teacher only for a student they create (`ensure_teacher_student_link`, the profile trigger); a student without an active link is assigned to a teacher by an admin. A teacher's lesson never creates or reopens a link: the lessons insert policy (`may_teach_student()`, `mayTeachStudentAs`) needs an active link, and moving a lesson to another student needs one for the new pair (owner decision 2026-12-23, migration `20261223160000`). Server code writing lessons with the service role checks `mayTeachStudentAs` itself, because the lesson trigger still links on its behalf.
Enforced: by review; RLS suites with two teachers (rule 20), `lib/access/unlinked-student-assignment.rls.test.ts`.

**14. Account id is not profile id.** `auth.users.id` differs from `profiles.id`; domain columns hold profile ids and are filtered by `profileId`.
Use: `lib/auth/loadAuthedProfile.ts` (`profileId`).
Enforced: typed schema; RLS suites.

**15. OAuth always carries `state`.** The callback checks `state` and the session of the account that started the flow.
Use: `lib/auth/google-oauth-state.ts`.
Enforced: unit tests of the state helper; by review for new providers.

## 3. Database

**16. Every change is an idempotent, immutable migration; expand, then contract.** No ad-hoc schema change, no edit of a merged file, never apply to production by hand.
Use: `supabase/migrations/`, `.claude/rules/migrations.md`.
Enforced: `deploy-db.yml` and `migrate-db.sh` (immutability hash, destructive-change gate, replay equals database), `check:structure` C21, `types-drift`.

**17. A new table ships complete, in one migration.** RLS enabled; policies `to authenticated`, one per command; explicit grants with `revoke` for `anon`; `created_at` / `updated_at` with `public.set_updated_at()`; foreign keys with explicit `on delete`; indexes on foreign keys and on columns used by policies. A closed set of values is `text` with a `CHECK`, not a new enum.
Use: pattern `supabase/migrations/20260718090500_assignments.sql`; helpers `public.is_admin()`, `public.is_teacher()`, `public.current_profile_id()`.
Enforced: by review; **planned gate** (`create table` without RLS, policy or `revoke … from anon`).

**18. A `SECURITY DEFINER` function is locked down.** `set search_path` in the definition itself (not a later `ALTER`), checks the caller inside, `revoke … from public, anon`, then `grant` to the role that needs it.
Use: examples in the baseline migration and `20261203130000_teacher_student_links.sql`.
Enforced: by review; **planned gate** (`security definer` without `set search_path` and `revoke` in the same file).

**19. Students write shared data through RPCs.** A student never updates a row shared with a teacher by a direct `UPDATE`; a `SECURITY DEFINER` function names the columns that may change.
Use: `student_update_assignment_status`, `student_complete_chord_drill` as the pattern.
Enforced: RLS suites; by review.

**20. A policy change or new table brings an RLS test with two teachers.** The test proves isolation: teacher A cannot see or change teacher B's rows; student cannot reach another student; anonymous gets nothing.
Use: `lib/testing/rls` (`seedTwoTeachers`, `signInAs`, `actAs`).
Enforced: `npm run test:rls` in CI; a table-and-function inventory against the suites — **planned gate**.

## 4. Services, errors, logs

**21. Typed clients.** Every Supabase client is created with the `Database` generic, and a service parameter is `SupabaseClient<Database>`. `database.types.ts` is generated, never hand-edited.
Use: `types/database.types.ts` (re-export of the root file); `createTypedClient` _(landing in PR #1320)_.
Enforced: `types-drift` (generated file); `check:structure` C18/C19; the generic itself by review.

**22. The client's origin is visible in the signature.** A service that runs outside a user request receives its client as a parameter; a service does not quietly create an admin client.
Use: pass the client from the route, action, or cron that owns the authorization.
Enforced: by review.

**23. Always receive `error`.** The `error` of a Supabase response is read on every call; an RLS refusal must not look like an empty result.
Use: `const { data, error } = …; if (error) …` with the logger and the response of rule 5.
Enforced: by review; **planned gate**.

**24. Multi-step writes are atomic.** Use one RPC, or claim the work with a conditional `UPDATE` backed by a unique index, so a retry or a second worker cannot do it twice.
Use: Postgres functions in migrations; conditional-update claim for jobs.
Enforced: by review.

**25. Logs go through the facade.** `createLogger('area')`, variables in the context object, no personal data (e-mail addresses are redacted), and the request context is set by the entry gate, also in actions and crons.
Use: `lib/logger` (`createLogger`, `runWithRequestContext`); e-mail redaction in the logger _(landing in PR #1316)_.
Enforced: ESLint `no-console`, `check:structure` C14 (hard fail) and C8.

**26. Configuration through one typed module per area, validated at start.** No scattered `process.env` reads in feature code; every name that code reads is documented where its area's config module declares it (`lib/env.ts` is the reference; `.env.example` is not tracked in this repo).
Use: `lib/env.ts` (`validateEnv`), `lib/invoicing/infakt-config.ts` as the shape (Zod schema, `skipped` / `invalid` outcomes).
Enforced: `check:structure` C11 (declared names); `process.env` outside config modules — **planned gate** (ratchet).

## 5. Integrations and background jobs

**27. Every job is safe to repeat and leaves a trace.** A second run does not duplicate sends or writes; each run records what it did.
Use: the dispatcher in `app/api/cron/`, `verifyCronSecret`, `secretsMatch` for constant-time comparison.
Enforced: `check:structure` C9 (secret check); idempotence by review.

**28. Every outgoing `fetch` has a timeout.** Use the shared helper; retry only transient failures, never non-idempotent writes.
Use: `lib/fetch-with-timeout.ts` (`fetchWithTimeout`) _(landing in PR #1318)_.
Enforced: **planned gate** (`fetch(` on the server without `signal`).

**29. Mail to people goes through the notification pipeline.** It has a kill switch, an unsubscribe link, and excludes demo accounts. No route sends mail on its own.
Use: `lib/services/notification-service.ts`, `lib/services/student-email-gate.ts`, `lib/notifications/unsubscribe-token.ts`.
Enforced: by review.

**30. A promise made to the user has code behind it.** Account deletion, data retention, "we will remind you": the feature that fulfils it exists and is tested before the text that promises it ships.
Use: `lib/auth/account-deletion.constants.ts` and its consumers.
Enforced: by review.

## 6. Tests and CI

**31. Code that touches data is tested on the real dev database.** Fakes are for external services, the clock and randomness. Each test creates its own rows with a unique token and deletes exactly those, by id, also when it fails. The harness refuses a production-shaped URL.
Use: `npm run test:rls`, `lib/testing/rls`, `tests/helpers/purge.ts`; suites named `*.rls.test.ts`.
Enforced: `leak-check` in teardown (strict in CI); `jest.mock('@/lib/supabase/…')` in new tests — **planned gate** (ratchet: the count does not grow).

**32. A standard without a check is a wish** (rule S9 in `structure.md`). Each rule above names its gate or is marked "by review" / "planned gate"; planned gates start as baseline ratchets in `scripts/ci/check-structure.sh` and only ever tighten.
Enforced: this document is reviewed together with `scripts/ci/README.md` whenever a gate is added.

## 7. Code quality

- **Size.** `.tsx` ≤ 200 lines, any other file ≤ 150, a function ≤ 50 (blank and comment lines excluded). New code is compliant from the start; an old file over the limit is split in the PR that changes it. Gate: ESLint `max-lines` with the `check:lint-baseline` ratchet.
- **Coverage.** Unit tests: global threshold in `jest.config.ts`, raised over time and never lowered; a new or changed backend file is aimed at ≥ 90 % lines, the core domain (tasks, lessons, songs, students) at 100 %. Integration: every table holding user data and every `SECURITY DEFINER` function the app calls has an RLS test with role isolation; every writing route and action has a test on the real database. E2E: the core flows (`npm run test:flows`) always green, at most 10 tests per feature, no percentage target.
- **DRY.** One exported name has one definition in `lib/` (`check:structure` C4, C20). Shared things have one home: the route gate, the teacher–student relation, error mapping, Postgres error codes, the timeout `fetch` helper, the app base URL, Zod schemas shared by form and server, generated types. The third copy of a block is extracted; two may stay. Do not merge code that only looks alike and changes for different reasons (two RLS policies, two e-mail templates).
- **SOLID, as far as it fits.** A route does authenticate → parse → call → map result; query modules only read, helper modules are pure, writes have their own file. Browser, session and admin clients stay separate modules, and server-only code is marked `server-only`. Code depends on facades (logger, `lib/ai`, an external client with an injected `fetch`), not on backends; `lib/` does not import from `app/` or `components/`. A new provider or channel is a new module behind an existing facade, not an `if` in every caller.
- **Unused code is not deleted by default.** Code without callers is often a finished backend that was never wired to the UI. Record a review task describing what it can do and what is missing, then connect it or let the owner decide on removal. Code that stays and is an entry point gets a role check.
- **Tests sit beside their subject** (`X.test.ts`, `X.unit.test.ts`); new tests do not go into `__tests__/`.
