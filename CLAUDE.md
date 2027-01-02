# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Strummy is a student management system for guitar teachers built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, and Supabase (PostgreSQL, Auth, RLS).

**Branches (since 2026-11-15)**: three long-lived branches, work flows one way —
feature branch → `dev` (integration, the default target of a new PR) → `test`
(release: frozen by the label `release-frozen` on its PR into `main`) → `main`
(production; merging into `main` deploys to Vercel and CI tags it
`release-YYYY-MM-DD`). A correction of a frozen release goes into `test` and a
hotfix into `main` (`.claude/rules/branch-safety.md`). No `production` branch
(deleted 2026-11-13, kept as tag `archive/production-2026-09-14`), no release
train. `package.json`'s `version` field is frozen and meaningless (the app is
not published to npm).

## Commands

```bash
# Development
npm run dev              # Start dev server (nodemon + next dev)
npm run build            # Production build
npm run lint             # Run ESLint
npm run typecheck        # TypeScript check (CI gates on this — run it before push)

# Testing
npm test                 # Jest unit tests (Supabase client stubbed)
npm test -- --watch      # Watch mode
npm run test:coverage    # With coverage report
npm run test:integration # Jest integration tests (modules wired together, client still stubbed)
npm run test:all         # Unit + integration
npm run test:rls         # RLS suites: the only Jest tests on a real database (dev stack)

# Database
npm run db:types         # Regenerate database.types.ts from the dev stack (on uwh, or with SUPABASE_DB_URL)
npm run db:types:check   # Fail if the committed types are stale (same access; exit 2 = could not check)
# The next two work on the Mac-local stack only and WIPE it; dev data: scripts/database/seeding/dev/
npm run setup:db         # Mac only: start + reset the local Supabase stack (refuses on uwh)
npm run seed             # Mac only: seed that local stack (refuses on uwh)
npm run setup:cloud      # Cloud session only: own throwaway stack + .env.local

# Core flows (the definition of basic full functionality — tests/flows/README.md)
npm run test:flows               # all flows, Desktop Chrome, dev stack
npm run test:flows -- --grep F03 # one flow
npx playwright test tests/e2e/auth/role-login.spec.ts --project="Desktop Chrome"  # one spec; never bare (see Testing)

# Ratchets that CI runs too
npm run check:structure     # structural drift (CI: check:structure:strict)
npm run check:gates         # backend and UI gates
npm run check:lint-baseline # ESLint warnings, size limits included
```

Do not add an npm script that is only a flag or a forwarding wrapper: document
the flag instead (`.claude/rules/structure.md`, S7 — held by review only).

## Branch Safety & Parallel Agents (MANDATORY)

> Canonical rules auto-load from `.claude/rules/branch-safety.md` — follow them;
> they are not repeated here. TL;DR: run `git branch --show-current && git status --short`
> before ANY task, never work on `main`, `test` or `dev`, create the
> `feature/`|`fix/`|`chore/`|`refactor/` branch BEFORE writing code, and give
> parallel agents worktree isolation (`isolation: "worktree"` on the Agent tool) or
> pre-created branches — parallel agents must never `git stash` or
> `git checkout -b` in a shared checkout.

## Development Workflow

> Canonical workflow auto-loads from `.claude/rules/workflow.md` (task → branch →
> commit format → test → PR into `dev` → merge commit, the non-blocking CI loop,
> remote sessions, PR descriptions). Not repeated here.

Four points worth their weight in every session:

- **Merging to `main` deploys to production.** Keep PRs small (≤ 500 lines, one
  flow per PR), write the body as 3–5 lines a user would understand, and open
  it into `dev`. A PR into `dev` merges once CI is green and `pr-review` gave
  ✅ for its head commit; **only the owner merges into `main`**, after checking
  `test`. Never arm auto-merge.
- **Manual test report before the commit** of any non-trivial change:
  `docs/manual-tests/YYYY-MM-DD-<feature>.html`, self-contained HTML with what
  changed, the exact steps, inputs and expected results, and real screenshots
  when a browser was used. Skip it only for typos and config one-liners.
- **Remote sessions** (Claude Code on the web) cannot reach the Obsidian vault or
  the `uwh` LAN. Skip those steps, say so in the PR body, and leave a vault
  follow-up note — do not fail the task over an unreachable Mac path.
- **Tasks live in the owner's external tracker** (OpenProject, outside this
  repo; GitHub Issues are not used for tasks). A PR that does a tracked task
  names it in the body as `OpenProject #N`; new work found on the way is
  reported to the owner for the tracker. **This repo is public:** security
  gaps, production/infra details, secrets and students' names never go into a
  PR, commit message or issue.

## Architecture

### Tech Stack

- **Frontend**: Next.js 16 App Router, React 19, Tailwind CSS 4, TanStack Query
- **Backend**: Supabase (PostgreSQL with RLS), Server Actions
- **Validation**: Zod schemas in `/schemas`
- **AI**: OpenRouter, Ollama and OpenAI behind the abstraction layer in `/lib/ai` (`AI_PROVIDER`; the default `auto` tries them in that order)
- **Testing**: Jest (unit, integration, RLS), Playwright (E2E). E2E covers critical flows and permissions only, max 10 per feature (see `.claude/rules/playwright-testing.md`).

### Directory Structure

Read first: `docs/PRD.md` (scope, journeys, feature specs), `docs/ARCHITECTURE.md` (stack, data flow, security boundary), `docs/DESIGN_SYSTEM.md` (tokens, shells, components) and `CONTEXT.md` (domain terms: Profile, Role, Flag, Teaches, Repertoire); then the per-domain blueprint in `docs/app-blueprint/`. Backend work (routes, actions, migrations, data tests) follows `docs/BACKEND_STANDARDS.md`; its short form for agents auto-loads from `.claude/rules/backend.md`. `AGENTS.md` is the short form for other coding agents: by default Claude Code does not load it while this file exists, and this file wins where they differ.

- `/app` -- Next.js App Router pages, API routes, Server Actions
- `/components` -- React components organized by domain (lessons, songs, users, etc.); `components/ui/` is the shadcn registry
- `/hooks` -- App-wide React hooks
- `/lib` -- Business logic: `/lib/ai` (AI providers), `/lib/services`, `/lib/supabase`
- `/schemas` -- Zod validation schemas
- `/types` -- TypeScript type definitions (`types/database.types.ts` only re-exports the generated `database.types.ts` in the repo root)
- `/supabase` -- Database migrations
- `/messages`, `/i18n` -- next-intl messages (`en`, `pl`) and config
- `/tests` -- Playwright: `tests/flows/` (core flows) and `tests/e2e/`
- `/scripts` -- Tooling by purpose (`ci/`, `database/`, `ops/`, `test-stack/`, …)
- `proxy.ts` -- Next.js 16 request proxy (the former `middleware.ts`): module switch (`lib/config/modules.ts`: a switched-off module's pages and API routes answer 404), session refresh, auth gate for `/dashboard` (deactivated accounts and `/dashboard/admin` included), locale cookie, CSP
- `.claude/agents/` -- Specialized AI agent configurations

### Role-Based Access Control

Three roles enforced via Supabase RLS: **Admin**, **Teacher**, **Student** — boolean columns on `profiles`, and one account can hold several. **Parent** (`is_parent`) is a flag with its own view and read policies, not a fourth role. `/dashboard` has one view per role and one for a parent: an account lands on teacher, then student, then parent, then admin, whichever it holds first, and `?view=admin|teacher|student|parent` opens another view it is entitled to.

### Database Changes (MANDATORY)

**Any change to the database MUST be captured as a migration file in `supabase/migrations/`. No exceptions** — tables, columns, enum values, functions/RPCs, triggers, indexes, grants and RLS policies alike. Never change the schema only ad-hoc (`psql`, Supabase Studio, the dashboard): an un-filed change is invisible to a fresh DB and to every other environment, and **will** cause drift. From file to production (what is immutable, what waits for approval): `.claude/rules/migrations.md`. What a new table or a `SECURITY DEFINER` function needs: `.claude/rules/backend.md`.

- Name the file `YYYYMMDDHHMMSS_short_description.sql` (two files with one timestamp fail `check:structure`) and write **idempotent** DDL: `create table if not exists`, `add column if not exists`, `create or replace function`, `drop policy/trigger if exists` before `create`.
- Match the existing RLS conventions — helpers `public.is_admin()`, `public.is_teacher()`, `public.current_profile_id()`, and the `public.set_updated_at()` trigger (see `supabase/migrations/20260718090500_assignments.sql`). The DB is the security boundary (ADR-0001). A student changes a row that a teacher owns or shares only through a `SECURITY DEFINER` function — an RPC (assignments, repertoire membership, theory progress and questions) or a trigger (logging practice creates or updates the song's repertoire row); direct write policies exist only for a student's own rows (for example practice sessions, song requests, quiz state, notes on a repertoire entry, profile fields).
- Applying a migration by hand to the **dev** stack for testing is fine (`docker exec -i supabase_db_StrummyDevelopment psql -U postgres -d postgres < <file>` on `uwh`), but the **file must still be committed**, and the change is yours to revert if the PR is closed without merging: a change on dev that no open pull request explains turns `db-parity` red for every other pull request into `dev` or `test` (on 2026-10-14 `ai_workflow_runs` did it to `migrations-replay`, which compared with dev then).
- Never hand-edit the generated `database.types.ts`: once the migration is on the dev stack, run `npm run db:types` and commit the result (`DB types drift` in CI fails on a stale file). Commit only what your migration explains: the dev stack can hold other pull requests' migrations, and CI compares with this branch's migrations alone.
- **Migrations reach each branch's database automatically** when they land on that branch (`deploy-db.yml`): `dev` → `StrummyDevelopment`, `test` → `StrummyTest`, `main` → `StudentProduction`. Never `psql` a migration into **StudentProduction** by hand.

### Database Connection

Three Supabase-CLI-managed stacks run on `uwh` (Ubuntu HP EliteDesk), NOT on this Mac (names in history and old docs: `StudentManager`, `StrummyProd`, `StudentDevelopment`):

- **`StrummyDevelopment`** (DEV — safe to migrate/seed): API/Kong `http://192.168.1.75:55321`, Postgres `192.168.1.75:55322`. `.env.local`'s `NEXT_PUBLIC_SUPABASE_LOCAL_URL` points here. New-format keys (`sb_publishable_…` / `sb_secret_…`).
- **`StrummyTest`** (the `test` branch): anonymised copy of production on ports `57321` / `57322`, rebuilt by `scripts/test-stack/` — a change made by hand is lost at the next refresh.
- **`StudentProduction`** (PROD — do NOT apply unproven changes): API/Kong `http://192.168.1.75:54321`, Postgres `192.168.1.75:54322`, reached in prod via a Cloudflare tunnel (hostname in the Vercel env vars — NOT in this file: the repo is public).

**⚠️ On `uwh`, port 54321 is PRODUCTION — never assume it's "local".** The optional Mac-local stack `StrummyLocal` (`supabase/config.toml`; `npm run setup:db` and `npm run seed` touch only it) uses the same port numbers on `localhost`: read the host before running anything against 54321 or 54322.

The app picks its database in `lib/supabase/config.ts`: `NEXT_PUBLIC_SUPABASE_LOCAL_URL` + `NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY` win when both are set (the dev stack); otherwise it uses the remote pair, which the cookie `sb-provider-preference=remote` forces. If the local URL is set but unreachable, `next dev` refuses to start and prints the fix; `DEV_ALLOW_REMOTE_FALLBACK=true` sends it to the remote — production — database instead, so never set it for work that writes. RLS tests take `RLS_TEST_SUPABASE_URL` (`lib/testing/rls/env.ts`); the harness refuses production-shaped URLs, `localhost:54321` included.

**⚠️ Never run `supabase stop`/`supabase start` on production without reading
`docs/runbooks/supabase-stack-restart.md` first.** The CLI rebuilds containers
from `config.toml` and drops every repair made outside it, so a restart
breaks auth e-mail links (they point at `127.0.0.1`), the mail templates,
realtime and the account policy — and **the restart itself
reports no error**. A dead link gives no error later either; a failed template
fetch fails the send itself: the mail does not go out, GoTrue returns an
error such as _"Error sending confirmation email"_ and logs a `templatemailer`
line. The runbook has the repair scripts (`scripts/ops/`) and the checks:
run them before walking away. Templates live in
`public/email/` (served by the app), not behind `content_path` in `config.toml`.
Verify a real send, not just the container env — see runbook section 3.

**Remote sessions** (Claude Code on the web) cannot reach the LAN and do not
need to: `npm run setup:cloud` starts a throwaway Supabase stack on the
session's own VM (migrations + seed, about 70 s) and writes `.env.local` for
it. The app and `test:rls` then run as usual, `test:flows` against a build;
after switching a branch or adding a migration run
`npm run setup:cloud -- fresh`. Setup and limits: `docs/remote-dev-db-access.md`.

## Agents

Project agents (`.claude/agents/`): `supabase-schema-architect` (schema design,
migrations, RLS) and `supabase-realtime-optimizer` (subscriptions). Features, UI,
tests and security reviews use the global agents (`feature-developer`,
`ui-engineer`, `test-engineer`, `security-reviewer`), which get this file and
`.claude/rules/` like any session; the project's own copies were removed on
2026-11-13 (they described another project). Project skills live in
`.claude/skills/`.

Every agent follows: the size limits in `.claude/rules/code-style.md`, no `any`,
RLS on every table, tests with the change, and **never merges into `main`** — a
PR into `dev` merges after green CI and the `pr-review` verdict
(`.claude/rules/workflow.md`). Task status lives in the owner's tracker, not in
the vault and not in this repo.

## Code Conventions

> Canonical conventions are in `.claude/rules/code-style.md`, which loads when you
> read or edit a file under `app/`, `components/`, `lib/`, `hooks/` or `schemas/` —
> component organization (`Parent.Section.tsx`), naming, size limits (`.tsx` files
> ≤200 lines, every other file incl. hooks ≤150, function bodies ≤50 — held in CI
> by `npm run check:lint-baseline` for `app/`, `components/`, `lib/` and `hooks/`;
> tests are exempt), shadcn/ui only, form validation, and mobile-first styling
> with `dark:` variants. Not repeated here.

**File naming under `components/` has ONE convention — always use it**, for new files and when renaming or moving one, never a second style, not even "temporarily": component `PascalCase.tsx`, sub-component `Parent.Section.tsx`, hook `useThing.ts`, support module `kebab-subject.role.ts` (`role` is a closed set: helpers · types · constants · styles · data · i18n · shared; never a bare `helpers.ts`, `format.ts` or `primitives.tsx`), barrel `index.ts`, directories `kebab-case/`, tests beside their subject. `components/ui/` is exempt (the shadcn registry). Enforced by `C6` in `npm run check:structure`; the table with examples, and how a role is added, are in `code-style.md`.

## Structure

> Canonical structural rules are in `.claude/rules/structure.md`, which loads when
> you read or edit a file under `app/`, `components/`, `lib/`, `hooks/`, `schemas/`,
> `types/` or `scripts/` — module layout, layering, duplicate names, generated
> files, dead code, version suffixes and module boundaries. Every rule there names
> the incident that produced it and the check that catches a recurrence.

Run `npm run check:structure` (read-only, about half a minute) before opening a
PR that moves or adds modules. Run locally, it fails on two things only — a file
that shadows a directory's `index.ts`, which is invisible to `tsc` and is how a
duplicate `authenticateRequest` survived unnoticed, and two migrations with one
timestamp — and reports the rest as warnings against
`scripts/ci/.structure-baseline`. CI runs `check:structure:strict`, where any
warning outside the baseline fails the build: fix it, or accept a reviewed
finding with `--update-baseline` (not possible for `C14`, `console.*` in
production code: strict fails on it even when it is in the baseline). `C11`
runs only where the untracked `.env.example` exists, so CI never sees its
warnings.

## Testing

**TDD workflow**: Write failing test → Implement → Refactor

Most tests are Jest unit tests beside their subject (`X.test.tsx`, `X.unit.test.ts`). Code that touches data is tested against a real database through the RLS harness (`*.rls.test.ts`; CI runs it on a GitHub-hosted runner with a fresh stack, `rls-hosted.yml`), not against a Supabase stub (`docs/BACKEND_STANDARDS.md`, rule 31); the unit and integration configs stub the client (integration helpers: `lib/testing/integration-helpers.ts`). Playwright covers critical flows and permissions only.

**Never run a bare `npx playwright test`** — it is every spec on ten browser and device projects; run one spec on `--project="Desktop Chrome"`. Every run with the default config ends in a global teardown that deletes rows by title, name and e-mail pattern in the database `.env.local` points at. Its production guard is a last net, not a permission: check which database `.env.local` points at and run Playwright against the dev stack and nothing else. If a run prints `Local Supabase not detected, using REMOTE configuration`, stop — the dev stack is unreachable.

Many older Jest tests still live in `__tests__/` directories — legacy, not the convention, and their number can only fall (gate `tests-dir` in `npm run check:gates`). New tests go beside their subject; a test moves out of `__tests__/` when its subject is touched.

## Deployment

**`dev` → `test` → `main`** (owner decision 2026-11-15; which database each
branch uses, the `test` → `main` gate, releases and hotfixes:
`.claude/rules/branch-safety.md`; history:
`docs/analysis/2026-10-11-development-process-audit.md`):

| Branch pushed           | Vercel target  | Serves                                  |
| ----------------------- | -------------- | --------------------------------------- |
| `main`                  | **production** | `strummy.online` + `strummy.vercel.app` |
| `test`                  | preview        | a preview URL per push                  |
| `dev`, any other branch | — (no build)   | check locally (`npm run dev`) and in CI |

- Merging a PR to `main` **is** the release (`release-tag.yml` then tags it and
  publishes a GitHub Release). Nothing else has to happen —
  **provided** Vercel's Production Branch is `main` and the Deployment Check
  **"DB ready for production"** (`deploy-db.yml`) is required in Vercel
  (Settings → Build and Deployment → Deployment Checks). A production build is
  then aliased to `strummy.online` only after its migrations are applied.
  _Verified 2026-11-13: production deployments are built from `main`.
  2027-01-01: the check is **not** required there yet. That release went live as
  soon as it was built, before its migrations were approved, and pages that need
  them failed meanwhile. Until it is: approve the `production-db` run while
  Vercel is still building (about 5 minutes). Only a release with a destructive
  migration (rule 4 in `.claude/rules/migrations.md`) has a run to approve; any
  other migrates by itself, and the gap lasts until `deploy-db.yml` is done._
- Vercel crons run on production deployments only (`vercel.json`: the daily
  dispatcher, which also drains the notification queue). A server timer is
  meant to drain it every 10 minutes (`scripts/ops/notification-queue/`); it
  works only once it is installed there and its script is on `main`, because
  the unit runs from a server checkout of `main`. Until then the dispatcher is
  the only trigger.
- `NEXT_PUBLIC_*` is inlined at build time: setting a var without a rebuild
  changes nothing.
- **CI on a pull request** (the header comment of each workflow file is the
  source of truth): `ci.yml` on every PR (lint, types, the structure, lint,
  gates and duplication ratchets, unit and integration tests, ≥ 90 % line
  coverage of changed `lib/` and `app/actions/` files — not on promotion PRs; a
  file covered only by RLS suites goes into
  `scripts/ci/.changed-coverage-exceptions.json` with the reason — build,
  gitleaks); `flows-hosted.yml` (**Core flows**) and `rls-hosted.yml` (**RLS
  policies**) on PRs into `dev`, `test` or `main`, on GitHub-hosted runners with
  a throwaway stack; `e2e.yml` (`migrations-replay`, **DB types drift**,
  `db-parity`), whose **E2E (Desktop Chrome)** job — the Playwright suite on
  that one project, without the `@ai` specs, stopping at the first test that
  fails all its retries — runs only when the PR touches `app/`, `components/`,
  auth, Supabase client, migration, `types/database.types.ts` or E2E paths (job
  `detect`) or has the label `e2e`. The label `extended-ci` adds knip,
  Lighthouse and Bruno. A label alone starts nothing: add it and then push (an
  empty commit is fine) or close + reopen the PR; `gh pr create --label` does
  not start them either. A branch pushed without a pull request runs nothing. A
  `hotfix/*` branch cut from `main` is built and checked by `main`'s own
  `vercel.json` and workflow files, which lag behind `dev` until the next
  release.
- **Other workflows**: timers on the server (`scripts/ops/nightly-e2e/`) start
  `e2e-test.yml` every day (the `test` branch on StrummyTest; posts the commit
  status "E2E on StrummyTest") and `nightly-e2e.yml` (the whole suite on the
  dev stack; its units also run from the server checkout of `main` and skip
  themselves while `scripts/ops/nightly-e2e/` is not on `main`).
  `review-gallery.yml` and `review-backend.yml` run after `Deploy DB` on `test`
  and when the `test` → `main` PR opens; they prepare the owner's review of
  `test` (`scripts/review/README.md`).

## Dev Credentials (Local Only)

The four role accounts (admin, teacher, student, parent — `*@dev.local`) use the
defaults in `playwright.config.ts` (`TEST_*_EMAIL` / `TEST_*_PASSWORD`), so E2E
and manual testing stay in sync. Those passwords belong to the
**`StrummyDevelopment`** stack only and the repo is public — never reuse them
anywhere else (StrummyTest and the CI stacks get the same four logins with
other passwords, `scripts/test-stack/e2e-accounts.sql`). Personal notes go in
`CLAUDE.local.md` (gitignored).

Semantics that matter to agents:

- The role accounts are `is_development: false`, so they are **not** blocked by
  `guardTestAccountMutation` — create/edit/delete flows work normally. (Accounts
  with `is_development: true` are blocked unless `DEMO_WRITES_ENABLED=true`.)
- Sample data on the dev stack comes from `scripts/database/seeding/dev/` (its
  README has the commands) and expects the role accounts to exist.
  `npm run seed` is **not** that: it wipes the Mac-local stack.

## No Test Accounts on Production (since 2026-10-20)

**Production holds only real users and the public demo cohort (`*@strummy.app`,
`lib/demo/demo-accounts.constants.ts`).** The QA accounts of 2026-07-30 and the
E2E admin of 2026-10-13 were deleted; do not recreate them. Every signed-in
test — Playwright, RLS, manual QA — runs somewhere else: on the dev stack
(`StrummyDevelopment`, `:55321`), on StrummyTest for the `test` branch, on
throwaway stacks in CI. Against production only the unauthenticated subset may
run:

```bash
E2E_SKIP_AUTH_PREFLIGHT=1 npm run test:pw:prod -- --grep @smoke
```

`playwright.prod.config.ts` runs only tests tagged `@prod-safe`, without the
global teardown, and refuses to start when an admin, teacher or student account
is configured for a production target (`assertNoRoleAccountsForProduction`).
Schema parity between the databases comes from migrations
(`supabase/migrations/`), never from test data: after each deploy,
`deploy-db.yml` checks that a replay of the branch's migrations equals the
database (test and production), and a 4-hourly job on `uwh` (outside this
repo) diffs the dev and production schemas after each backup.

## Next.js 16 is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices. (`next dev` keeps the same notice in a managed block of `AGENTS.md`; this copy is kept by hand, because that file is not loaded here.)
