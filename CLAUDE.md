# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Strummy is a student management system for guitar teachers built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, and Supabase (PostgreSQL, Auth, RLS).

**Branches (since 2026-11-15)**: three long-lived branches, work flows one way —
feature branch → `dev` (integration, the target of every new PR) → `test`
(release: frozen by the label `release-frozen` on its PR into `main`) → `main`
(production; merging into `main` deploys to Vercel and CI tags it
`release-YYYY-MM-DD`). No `production` branch, no release train. `package.json`'s `version`
field is frozen and meaningless (the app is not published to npm).

## Commands

```bash
# Development
npm run dev              # Start dev server (uses nodemon)
npm run build            # Production build
npm run lint             # Run ESLint
npm run typecheck        # TypeScript check (CI gates on this — run it before push)

# Testing
npm test                 # Run Jest unit tests
npm test -- --watch      # Watch mode
npm run test:coverage    # With coverage report
npm run test:integration # Run Jest integration tests
npm run test:all         # Run unit + integration tests
npx playwright test      # Run E2E tests (Playwright)

# Database
npm run setup:db         # Mac only: start + reset the local Supabase stack (refuses on uwh)
npm run seed             # Mac only: seed that local stack (refuses on uwh)
npm run setup:cloud      # Cloud session only: own throwaway stack + .env.local

# Core flows (the definition of basic full functionality — tests/flows/README.md)
npm run test:flows               # all flows, Desktop Chrome, dev stack
npm run test:flows -- --grep F03 # one flow
```

## Branch Safety & Parallel Agents (MANDATORY)

> Canonical rules auto-load from `.claude/rules/branch-safety.md` — follow them;
> they are not repeated here. TL;DR: run `git branch --show-current && git status --short`
> before ANY task, never work on `main`, create the `feature/`|`fix/`|`chore/`|`refactor/`
> branch BEFORE writing code, and give parallel agents worktree isolation
> (`isolation: "worktree"` on the Agent tool) or pre-created branches — parallel
> agents must never `git stash` or `git checkout -b` in a shared checkout.

## Development Workflow

> Canonical workflow auto-loads from `.claude/rules/workflow.md` (branch → commit
> format → test → PR → squash-merge, the non-blocking CI loop, and release-notes
> rules). Not repeated here.

Two points worth their weight in every session:

- **Merging to `main` deploys to production.** Keep PRs small (≤ 500 lines, one
  flow per PR), write the body as 3–5 lines a user would understand, and open
  it into `dev`. A PR into `dev` merges once CI is green and `pr-review` gave
  ✅ for its head commit; **only the owner merges into `main`**, after checking
  `test`. Never arm auto-merge.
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
- **AI**: OpenRouter (cloud) and Ollama (local) via abstraction layer in `/lib/ai`
- **Testing**: Jest (unit + integration), Playwright (E2E). E2E covers critical flows and permissions only, max 10 per feature (see `.claude/rules/playwright-testing.md`).

### Directory Structure

Four root-level docs describe the whole system — read them before the per-domain blueprint: `docs/PRD.md` (scope, journeys, feature specs), `docs/ARCHITECTURE.md` (stack, data flow, security boundary), `docs/DESIGN_SYSTEM.md` (tokens, shells, components), `AGENTS.md` (tool-agnostic ground rules; this file wins where they differ). Backend work (routes, actions, migrations, data tests) follows `docs/BACKEND_STANDARDS.md`; its short form for agents auto-loads from `.claude/rules/backend.md`.

- `/app` -- Next.js App Router pages, API routes, Server Actions
- `/components` -- React components organized by domain (lessons, songs, users, etc.)
- `/lib` -- Business logic: `/lib/ai` (AI providers), `/lib/services`, `/lib/supabase`
- `/schemas` -- Zod validation schemas
- `/types` -- TypeScript type definitions
- `/supabase` -- Database migrations
- `proxy.ts` -- Next.js 16 request proxy (the former `middleware.ts`): auth gate for `/dashboard`, CSP, locale cookie
- `.claude/agents/` -- Specialized AI agent configurations

### Role-Based Access Control

Three roles enforced via Supabase RLS: **Admin**, **Teacher**, **Student**. Currently teacher dashboard displays admin view (owner is only teacher).

### Database Changes (MANDATORY)

**Any change to the database MUST be captured as a migration file in `supabase/migrations/`. No exceptions.** This covers tables, columns, enum values, functions/RPCs, triggers, indexes, grants, and RLS policies.

- **Never** make a schema change only ad-hoc (via `psql`, Supabase Studio, or the dashboard) without committing a matching migration file. The file is the source of truth — an un-filed change is invisible to a fresh DB and every other environment, and **will** cause drift.
- Naming: `YYYYMMDDHHMMSS_short_description.sql` (timestamp prefix keeps them ordered).
- Write **idempotent** DDL so a migration is safe to re-apply: `create table if not exists`, `add column if not exists`, `create or replace function`, `drop policy/trigger if exists` before `create`.
- Match the existing RLS conventions — helpers `public.is_admin()`, `public.is_teacher()`, `public.current_profile_id()`, and the `public.set_updated_at()` trigger (see `supabase/migrations/20260718090500_assignments.sql`). The DB is the security boundary (ADR-0001): students write via `SECURITY DEFINER` RPCs, never direct table UPDATEs.
- Applying a migration by hand (e.g. `psql` into a dev container) for testing is fine, but the **file must still be committed**. Never hand-edit `types/database.types.ts` as a substitute for a migration; regenerate types (`supabase gen types`) if a typed consumer needs the new shape.
- **Migrations reach each branch's database automatically** when they land on that branch: push to `dev` → `StrummyDevelopment`, `test` → `StrummyTest`, `main` → `StudentProduction` (`.github/workflows/deploy-db.yml` → `scripts/e2e-remote/migrate-db.sh`: backup, apply pending files in order, record them in `strummy_ops.applied_migrations`, then a replay of the branch's migrations must equal the database — test and prod). Never `psql` a migration into **StudentProduction** by hand. Destructive files (drop/rename/type change/truncate/delete) wait for approval on the `production-db` environment before production. Rules: `.claude/rules/migrations.md`.
- A branch migration you apply to the **shared dev stack** for testing is yours to revert if the PR does not merge — an abandoned one turns `migrations-replay` red for everyone (2026-10-14, `ai_workflow_runs`).

### Database Connection

Dual connections: "local/dev" Supabase for development, prod for production. Configured via `NEXT_PUBLIC_SUPABASE_LOCAL_*` (dev) and the live URL / tunnel (prod).

**Supabase stacks (uwh, Ubuntu HP EliteDesk — verified 2026-07-20)**: two Supabase-CLI-managed stacks run on `uwh`, NOT on this Mac. (The older `StudentManager` / `StrummyProd` names are stale; the dev stack was `StudentDevelopment` until 2026-10-20 — grep history under that name.)

- **`StrummyDevelopment`** (DEV — safe to migrate/seed): API/Kong `http://192.168.1.75:55321`, Postgres `192.168.1.75:55322`. `.env.local`'s `NEXT_PUBLIC_SUPABASE_LOCAL_URL` points here. New-format keys (`sb_publishable_…` / `sb_secret_…`).
- **`StudentProduction`** (PROD — do NOT apply unproven changes): API/Kong `http://192.168.1.75:54321`, Postgres `192.168.1.75:54322`, reached in prod via a Cloudflare tunnel (hostname in the Vercel env vars — NOT in this file: the repo is public). **⚠️ Port 54321 is PRODUCTION — never assume it's "local".**

Node `fetch` reaches the LAN IPs fine now (the old `EHOSTUNREACH`-on-LAN quirk is resolved). Apply a migration to dev for testing with `docker exec -i supabase_db_StrummyDevelopment psql -U postgres -d postgres < <file>` on `uwh`. For RLS integration tests, point `RLS_TEST_SUPABASE_URL` at the dev stack (see `lib/testing/rls/env.ts`) — the harness hard-refuses to run against prod.

**⚠️ Never run `supabase stop`/`supabase start` on production without reading
`docs/runbooks/supabase-stack-restart.md` first.** The CLI rebuilds containers
from `config.toml`, which cannot express `GOTRUE_MAILER_URLPATHS_*`, so every
restart re-points auth email links at `127.0.0.1` — invites and password resets
are delivered with a dead link and **nothing errors**. Repair with
`~/ops/restore-gotrue-mail-urls.py prod` (source: `scripts/ops/`) and verify
before walking away.

The same script also owns `GOTRUE_MAILER_TEMPLATES_*`. Those are the louder
failure: the CLI aims them at a Kong endpoint that serves nothing, GoTrue counts
a failed template fetch as a failed **send**, and sign-up/reset/invite all die
with _"Error sending confirmation email"_. Templates therefore live in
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
`ui-engineer`, `test-engineer`, `security-reviewer`), which read this file and
`AGENTS.md`. The project's own copies were removed on 2026-11-13: they described
another project (Instagram, NextAuth) and a release model this repo no longer
has. Project skills live in `.claude/skills/`.

Every agent follows: the size limits in `.claude/rules/code-style.md`, no `any`,
RLS on every table, tests with the change, and **never merges into `main`** — a
PR into `dev` merges after green CI and the `pr-review` verdict
(`.claude/rules/workflow.md`). Vault task: WIP before starting, done after the merge.

## Code Conventions

> Canonical conventions auto-load from `.claude/rules/code-style.md` — component
> organization (`Parent.Section.tsx`), naming, size limits (`.tsx` files ≤200
> lines, every other file incl. hooks ≤150, function bodies ≤50 — held in CI by
> `npm run check:lint-baseline`), shadcn/ui usage, form validation, and
> mobile-first styling with `dark:` variants. Not repeated here.

### File naming under `components/` — ALWAYS follow this

Settled 2026-07-31 and applied to the whole tree in one pass. **There is one
convention. Always use it — for new files, and when renaming or moving an
existing one. Never reintroduce a second style, not even locally, not even
"temporarily".**

| Kind           | Shape                                       | Example                  |
| -------------- | ------------------------------------------- | ------------------------ |
| Component      | `PascalCase.tsx`                            | `SongForm.tsx`           |
| Sub-component  | `Parent.Section.tsx`                        | `SongForm.Preview.tsx`   |
| Hook           | `useThing.ts`                               | `useSongPicker.ts`       |
| Support module | `kebab-subject.role.ts`                     | `song-picker.helpers.ts` |
| Barrel         | `index.ts`                                  |                          |
| Directory      | `kebab-case/`                               | `songs/song-picker/`     |
| Test           | colocated, subject's name + optional flavor | `SongForm.unit.test.tsx` |

`role` is a closed set: **helpers · types · constants · styles · data · i18n ·
shared**. A bare support module (`format.ts`, `primitives.tsx`, `helpers.ts`) is
never acceptable — that is exactly how four different `Card` components ended up
behind four `primitives.tsx` imports. A module exporting several components is
PascalCase named for the group (`LessonDetailPrimitives.tsx`).

`components/ui/` is exempt — it is the shadcn registry and keeps that project's
filenames.

**Enforced:** `C6` in `npm run check:structure`. Adding a role means editing the
table in `.claude/rules/code-style.md` and `C6_ROLES` in
`scripts/ci/check-structure.sh` in the same commit — otherwise it is not a role.

## Structure

> Canonical structural rules auto-load from `.claude/rules/structure.md` — module
> layout, layering, duplicate names, generated files, dead code, and version
> suffixes. Every rule there names the incident that produced it and the check
> that catches a recurrence.

Run `npm run check:structure` (2s, read-only) before opening a PR that moves or
adds modules. It fails hard on one thing only — a file that shadows a
directory's `index.ts`, which is invisible to `tsc` and is how a duplicate
`authenticateRequest` survived unnoticed. Everything else is a warning against
`scripts/ci/.structure-baseline`, so only **new** drift surfaces; accept
reviewed findings with `--update-baseline`.

## Testing

**TDD workflow**: Write failing test → Implement → Refactor

**Pyramid**: 70% unit (Jest), 20% integration (Jest), 10% E2E (Playwright)

- **Unit tests**: `npm test` — full unit suite (~290 suites / ~3.8k tests as of 2026-07; treat counts as approximate, they grow)
- **Integration tests**: `npm run test:integration` — uses `jest.config.integration.ts`
- **E2E tests**: `npx playwright test` — journey specs + per-domain suites under `tests/e2e/`
- **RLS tests**: `npm run test:rls` — the ONLY suites hitting a real database (dev stack locally; CI runs them on a GitHub-hosted runner against a fresh stack, `rls-hosted.yml`)
- **All Jest tests**: `npm run test:all`

Integration test helpers live in `lib/testing/integration-helpers.ts`.
Tests are colocated beside their subject (`X.test.tsx`, `X.unit.test.ts`); about half of the Jest test files (329 of 669 on 2026-12-07) still live in `__tests__/` directories — legacy, not the convention. New tests go beside their subject; a test moves out of `__tests__/` when its subject is touched.

## Deployment

**`dev` → `test` → `main`** (owner decision 2026-11-15; replaces the
one-branch model of 2026-10-11,
`docs/analysis/2026-10-11-development-process-audit.md`):

| Branch pushed           | Vercel target  | Serves                                  |
| ----------------------- | -------------- | --------------------------------------- |
| `main`                  | **production** | `strummy.online` + `strummy.vercel.app` |
| `test`                  | preview        | a preview URL per push                  |
| `dev`, any other branch | — (no build)   | check locally (`npm run dev`) and in CI |

_Since 2026-11-22 `vercel.json` (`git.deploymentEnabled` + `ignoreCommand`)
builds `main` and `test` only. Hobby allows 100 deployments a day: on
2026-11-22, 97 of the last 100 were Strummy — 46 previews of `dev`, one per
merge, and 2–3 per feature branch — and the limit refused a gitara-lekcje
production deploy. Nothing automatic read those previews._

- Feature PRs target `dev`. `dev` → `test` and `test` → `main` are PRs too;
  only the owner merges into `main`. A production hotfix branches from
  `main`, goes to `main` on the owner's instruction, and is merged back into
  `dev` and `test` the same day. How a release is frozen, corrected and tagged:
  `.claude/rules/branch-safety.md`, "A release".
- `deploy-db.yml` runs on every push to `dev`, `test` and `main`: a migration
  reaches a database when it lands on that database's branch.
- Which database each branch uses, the `test` → `main` gate and what is not
  built yet: `.claude/rules/branch-safety.md`.
- Merging a PR to `main` **is** the release (`release-tag.yml` then tags it and
  publishes a GitHub Release). Nothing else has to happen —
  **provided** Vercel's Production Branch is `main` and the Deployment Check
  **"DB ready for production"** (`deploy-db.yml`) is required in Vercel
  (Settings → Build and Deployment → Deployment Checks). A production build is
  then aliased to `strummy.online` only after its migrations are applied.
  _Verified 2026-11-13: production deployments are built from `main`._
- Crons run on production deployments only (`vercel.json`, daily dispatcher).
- `NEXT_PUBLIC_*` is inlined at build time: setting a var without a rebuild
  changes nothing.
- Gates before a merge: `ci.yml` (lint, types, unit + integration tests, build)
  and `e2e.yml`'s **Core flows** job (`npm run test:flows`, every PR). The full
  Playwright matrix needs the `e2e` label; knip / Lighthouse / Bruno need
  `extended-ci` — add the label and then push (an empty commit is fine) or close +
  reopen the PR: a label alone starts nothing, and `gh pr create --label` does
  not either.
  `nightly-e2e.yml` runs
  the whole suite against the DEV stack, started by systemd timers on `uwh`
  (`scripts/ops/nightly-e2e/`, since 2026-11-16 — GitHub ran the crons hours
  late): 03:17 Warsaw full device matrix + tracking issue; 09:17 / 15:17 /
  21:17 Desktop Chrome, only when `dev` or the dev schema changed. The
  timers dispatch it on `dev`, the branch whose migrations the dev stack holds. Each run
  prints its report on its summary page.
  `e2e-test.yml` runs the whole suite on the `test` branch against
  **StrummyTest** (anonymised production copy) daily at 12:00 Europe/Warsaw (uwh timer) and on
  dispatch, and posts the commit status "E2E on StrummyTest" on the tested
  `test` commit — the E2E half of the test → main gate (`scripts/test-stack/README.md`).
  `review-gallery.yml` is the human half: every main screen of `test` beside
  `main` (desktop + phone, Polish, people from the copy), changed ones first,
  LAN-only and linked from the PR's review page (`scripts/review/README.md`)
  — and `review-backend.yml` beside it: what the merge changes in production's
  schema, in words, with the migrations that wait for approval.
- The `production` branch (deleted 2026-11-13, kept as tag
  `archive/production-2026-09-14`) and the two-stage history (2026-08-16 →
  2026-10-11) are explained in `docs/analysis/2026-10-11-development-process-audit.md`;
  releases cut in that era stay at https://github.com/PiotrRomanczuk/strummy/releases.

## Dev Credentials (Local Only)

The three role accounts (Admin / Teacher / Student) of the **`StrummyDevelopment`**
stack use the defaults in `playwright.config.ts` (`TEST_*_EMAIL` / `TEST_*_PASSWORD`),
so E2E and manual testing stay in sync. They exist only on dev and the repo is
public — never reuse them anywhere else. Personal notes go in `CLAUDE.local.md`
(gitignored; a template is in `.local-stack/CLAUDE.local.md.clean`).

Semantics that matter to agents:

- The role accounts are `is_development: false`, so they are **not** blocked by
  `guardTestAccountMutation` — create/edit/delete flows work normally. (Accounts
  with `is_development: true` are blocked unless `DEMO_WRITES_ENABLED=true`.)
- Google SSO does not work against a LAN dev stack — use email/password.
- Seed with: `npm run seed`

## No Test Accounts on Production (since 2026-10-20)

**Production holds only real users and the public demo cohort (`*@strummy.app`,
`lib/demo/demo-accounts.constants.ts`).** The 2026-07-30 QA accounts
(`p.romanczuk+testteacher@…`, `+teststudent@…`) and the 2026-10-13 E2E admin
were deleted; do not recreate them. Every signed-in test — Playwright, RLS,
manual QA — runs against the **dev stack** (`StrummyDevelopment`, `:55321`).
Against production only the unauthenticated subset may run:

```bash
E2E_SKIP_AUTH_PREFLIGHT=1 npm run test:pw:prod -- --grep @smoke
```

`playwright.prod.config.ts` refuses to start when a `TEST_*_EMAIL` is set for a
production target (`assertNoRoleAccountsForProduction`). Schema parity between
dev and prod comes from migrations (`supabase/migrations/`), never from test
data; the 4-hourly cycle on `uwh` diffs the two schemas after each backup.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
