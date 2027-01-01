## Backend rules for agents

_2026-12-07. Short operational form of `docs/BACKEND_STANDARDS.md` (rule numbers in brackets). Read that document for the reasoning. Helpers marked "landing" are in an open PR (#1315–#1320): if they are not on `dev` yet, follow the pattern and do not invent a second one._

### Writing a route (`app/api/**/route.ts`)

- Wrap the handler: `withApiAuth(request, handler, { requiredRole })`. Role in the option, not in an `if`. Cron: `verifyCronSecret`. Webhook: verify the signature or secret first. [1]
- Parse everything with a Zod schema from `/schemas`, including `[id]` (`parseId` from `lib/api/validate-id.ts`). [3]
- Mutation: block demo accounts with `guardTestAccountMutation` (or the `blockDemo` option, landing in #1317). [8]
- A key from an API client works only on routes you explicitly mark external (`allowApiKey`, landing in #1317). [10]
- Handler body: authenticate → parse → call → map the result. try/catch around the call (`check:structure` C15).

### Writing a Server Action (`'use server'`)

- Every exported function is a public endpoint: establish the caller itself (`getUserWithRolesSSR()`, or `authorizeAction` / `runAction`, landing in #1319), check role **and** the rows it may touch. Do not export helpers from the file. [2]
- Return `{ <result> } | { error }`; do not throw (C17). `throw` only in reads for Server Components. [7]

### Errors and responses

- Failure: `{ error: string }` plus status; 401 no identity, 403 no permission. Helpers `apiErrorResponse`, `validationErrorResponse`, `dbErrorResponse` and `lib/api/pg-error-codes.ts` land in #1315; until then use `mapSupabaseError` / `errorResponse` from `lib/api/errors.ts`. [4, 5]
- Never put `error.message` of the database or an external API in a response; log it, send fixed text. [5]
- Success: `{ <resource>: … }`, never `data`; lists with `listResponse` and a capped `limit`. [6]
- Always read the `error` of a Supabase call; an RLS refusal is not "no rows". [23]
- Logs: `createLogger('area')` from `@/lib/logger`, no `console.*`, no e-mails or tokens in context (redaction lands in #1316). [25]

### Admin client (`createAdminClient`)

- It bypasses RLS. Use it only after checking the caller's role **and** scope (own rows, own students), with a comment saying why the session client is not enough; module starts with `import 'server-only'`. [12]
- Teacher–student relation: `teachesStudent` from `lib/access/teacher-student-check.ts`; do not write a new query for it. [13]
- Do not repeat RLS predicates as filters in code. [11]
- Account id (`auth.users.id`) is not profile id: filter domain columns by `profileId` from `loadAuthedProfile`. [14]

### Migration with a new table or a `SECURITY DEFINER` function

- Idempotent file in `supabase/migrations/`, never edit a merged one (`migrations.md`). [16]
- New table, same file: `enable row level security`; one policy per command `to authenticated`; explicit grants and `revoke … from anon`; `created_at`/`updated_at` with `public.set_updated_at()`; foreign keys with explicit `on delete`; indexes on FKs and on policy columns; closed value sets as `text` + `CHECK`. [17]
- Definer function: `set search_path` inside the definition, caller check inside, `revoke … from public, anon`, `grant` to the needed role. [18]
- Student writing shared data: an RPC, not a direct `UPDATE`. [19]
- Same PR: an RLS test with two teachers. [20]

### Tests that touch data

- Real dev database through `lib/testing/rls` (`npm run test:rls`), not a Supabase stub. Fakes only for external services, the clock, randomness. [31]
- Two teachers (`seedTwoTeachers`): A must not see or change B's rows; student and anonymous checked too. [20]
- Put one unique token in everything you create; delete exactly your rows by id or token (`tests/helpers/purge.ts`), also when the test fails. Do not add patterns to `tests/helpers/cleanup.ts`.
- New tests go beside the file (`X.test.ts`), not in `__tests__/`.

### External calls and jobs

- Every server-side `fetch` through `fetchWithTimeout` (`lib/fetch-with-timeout.ts`, landing in #1318). Retry only transient errors. [28]
- A job must be safe to run twice and leave a trace; claim work with a conditional `UPDATE` plus a unique index. [24, 27]
- Mail to people only through the notification pipeline (`lib/services/notification-service.ts`). [29]
- Configuration: read through one typed module per area, never new scattered `process.env`; document every new name in the config module that reads it (`lib/env.ts` is the reference; `.env.example` is not tracked). [26]
- Typed clients: `Database` generic everywhere (`createTypedClient`, landing in #1320). [21]

### Unused code

- Do not delete code with no callers: it may be a finished backend that was never wired to the UI. Write a review task (what it does, what is missing, connect or remove) and leave the code. If it is an entry point, give it a role check.

### Before you push

`npm run lint && npm run typecheck && npm test`, plus `npm run test:rls` for data code and `npm run check:structure` when you add or move modules. A rule marked "by review" or "planned gate" in `docs/BACKEND_STANDARDS.md` still applies; the reviewer is the check.
