# GitHub Actions CI/CD

Ten workflow files: `ci.yml`, `e2e.yml`, `rls-hosted.yml` (the required
`RLS policies` check) and `flows-hosted.yml` (the `Core flows (Desktop Chrome)`
check) run on PRs and on pushes to `main` (`ci.yml` also on
`dev` and `test`); `deploy-db.yml` migrates each branch's own database
after a push to `dev`, `test` or `main` (plus an hourly fallback on `main`);
`e2e-test.yml` runs the suite against StrummyTest daily at 12:00 (self-hosted `uwh`
runner, zero billed minutes); `nightly-e2e.yml` runs the full suite against dev,
started by systemd timers on `uwh` (`scripts/ops/nightly-e2e/`); `review-gallery.yml` and `review-backend.yml`
follow `test` (after their database migrates, and when the test → main PR opens);
`release-tag.yml` tags each push to `main`.
Three long-lived branches since 2026-11-15: `dev` → `test` → `main`, and `main`
→ Vercel production; the `production` branch, `release-train.yml` and the old
version-bumping release job were removed on 2026-11-13.

No workflow merges a PR (`auto-merge.yml` was removed and repo auto-merge
switched off on 2026-11-13). A PR into `dev` is merged once CI is green and the
`pr-review` agent gave its verdict for the head commit; only the owner merges
into `main` (`.claude/rules/workflow.md`). Merges are made with a personal `gh`
login, so each one is an ordinary push and the `push` triggers fire.
**The `.yml` files' inline comments are the source of truth** — they carry the
measured timings, cost rationale, and past incident notes. This README is only
a map.

Labels that widen a PR's CI: `e2e` (full Playwright matrix), `extended-ci`
(knip, Lighthouse, Bruno). Without them a PR runs quality gates, gitleaks, the
DB checks and the **Core flows** suite. To run them add the label and then push
(an empty commit is fine) or close + reopen the PR — adding a label alone starts
nothing (`labeled` is not a trigger since 2026-11-13: every label used to cancel
the suite in flight), and `gh pr create --label` adds labels after the `opened`
event, so it starts nothing either.

This repo is **public**, so hosted-runner minutes are free (`gh repo view` →
visibility: PUBLIC). Everything that doesn't need the dev database runs on
`ubuntu-latest`; only jobs that need `StrummyDevelopment`/`StudentProduction`
run on the self-hosted `uwh` box. Every self-hosted job requires
`needs.guard.outputs.trusted == 'true'` — the `guard` job (`Trusted source`)
sets that to `false` for fork PRs and Dependabot PRs (by PR author and branch,
not only by `github.actor`), since a skipped required check reports as
neutral/passing otherwise.

## `ci.yml` — quality gates, static checks, perf/a11y

Triggers: push to `main`, every PR whatever its base (stacked PRs included);
`edited` re-runs it when a base is retargeted. All jobs `ubuntu-latest`.

- **quality-gates** (`Lint, types, tests, build`, **required**): lint +
  typecheck (concurrent), structure check, the full unit suite with coverage
  thresholds (PRs and `main` alike), integration tests, Next.js build. On a PR
  into `test` its first step is **Release freeze**
  (`scripts/ci/check-release-freeze.sh`): `dev` is refused while the open
  test → main PR has the label `release-frozen`, and nothing but `dev`, `main`,
  `fix/*` and `hotfix/*` may enter `test`. Adding or removing the label re-runs
  nothing: re-run the job by hand.
- **knip** (`Unused code (knip)`, `extended-ci` label only, `--no-exit-code`): unused
  files/exports/dependencies, scoped to `app/components/lib/hooks/schemas/types`.
  Not yet required — first pass surfaced real findings nobody has triaged.
- **gitleaks** (`Secret scan (gitleaks)`): full-history secret scan against
  `.gitleaks-baseline.json` (220 pre-existing findings, 219 false positives +
  one expired token — see `docs/runbooks/2026-08-05-gitleaks-history-audit.md`).
  Only flags something new.
- **lighthouse-ci** (`Performance + a11y`, `extended-ci` label only, **always advisory** —
  every step `continue-on-error`): Lighthouse (perf/a11y/best-practices/SEO)
  and `@axe-core/cli` against the unauthenticated homepage, built with
  placeholder Supabase + mock `CRON_SECRET`/`GMAIL_*` env (same pattern as
  quality-gates). Lighthouse's performance score is a _simulated_ mobile/4x-CPU
  estimate, not real load time — read the job's own comment before trusting
  the number.

## `e2e.yml` — Playwright + DB checks (self-hosted `uwh` runner, zero billed minutes)

Triggers: manual dispatch, push to `main`, PRs (jobs are gated — see below).

- **detect**: classifies the PR diff; risky paths (auth, migrations, e2e infra)
  auto-enable the full suite. The `e2e` label is the manual override.
- **e2e** (`E2E (Desktop Chrome)`, **required**): full Playwright suite
  against the `StrummyDevelopment` stack. Gated on dispatch / label /
  risky-path detection — never every PR.
- **flows** (`Core flows (elite, manual)`, dispatch only since 2026-12-08):
  `npm run test:flows` against the shared dev database on the self-hosted
  runner — the way back if the hosted job fails for reasons of its own. The
  `Core flows (Desktop Chrome)` check runs in `flows-hosted.yml` (below).
- **bruno** (`extended-ci` label only): the GET requests
  of the Bruno collection (`bruno/strummy/`, `run-bruno.sh local --get-only`,
  `cron/` left out) against a build of the branch. GitHub-hosted, with a
  throwaway stack: the job seeds the role logins, so the requests are signed in
  as admin. The smoke step is `continue-on-error` until a few runs show which
  requests a fresh stack answers differently from dev.
- **db-parity**: prod-vs-dev schema diff (read-only), ungated — makes the E2E
  green transferable to prod. Migrations not yet on `main` (counted against
  `main`, so stacked PRs work) are allowed to be on dev already.
- **test-data-report** (`Test-data hygiene report`, advisory, ungated):
  read-only sweep of `StudentProduction` for QA/test-account drift —
  dev-flagged profiles (reported as critical), plus-alias emails, duplicate
  lesson bookings, duplicate `song_of_the_week` rows. Counts only, because logs
  and summaries of a public repository are public. Never deletes; a finding
  does not fail the build, a database that does not answer does. The counts
  land in the job summary for a human to act on.
- **migrations-replay**: replays `supabase/migrations` into a throwaway
  database and diffs the result against dev — catches schema changes applied
  by hand and never filed as a migration. Ungated.
- **types-drift** (`DB types drift`, **required**): generated
  `database.types.ts` vs the schema the branch's own migrations build in a
  scratch database (not the shared dev stack, which may hold other open PRs'
  migrations — #1100).
- **rls** (`RLS policies (elite, manual)`, dispatch only since 2026-12-07): the
  RLS suites against the shared dev database on the self-hosted runner — a
  second opinion and the way back if the hosted job fails for reasons of its
  own. The required `RLS policies` check runs in `rls-hosted.yml` (below).

The three schema checks cover one triangle and none of them substitutes for
another: `db-parity` = prod vs dev, `types-drift` = generated types vs the branch's
migrations (replayed into a scratch database since #1100),
`migrations-replay` = the migration chain vs dev.

`db-parity` and `migrations-replay` tolerate other open PRs' migrations that are
already on the branch database (a branch may apply its migration to dev before merging):
`fetch-open-pr-migrations.sh` downloads the migrations other open PRs add —
branches of this repo only, never forks, because the SQL runs as `postgres` in
the dev container — and `open-pr-migrations.lib.sh` keeps each PR's set only if
applying it on a copy of the scratch database brings it closer to that
database. The fetch step runs on `pull_request` events only, so checks on pushes
stay strict. A migration nobody applied changes nothing; an object no open PR
explains still fails (#1100). `types-drift` sidesteps the question: it generates
the types from the branch's migrations alone, in the dev container, whichever
branch the PR targets.

## `rls-hosted.yml` — `RLS policies` (**required**) on a hosted runner (since 2026-12-07, #3059)

The only Jest suites that hit a real database: every other Jest suite mocks
the Supabase client, which cannot fail on an RLS policy. Every PR
into `dev`/`test`/`main` (`edited` included, as in `e2e.yml`), every push to
`main` and on dispatch, `ubuntu-latest` only: the Supabase CLI (2.122.1)
starts a throwaway stack inside the job on ports 553xx (Postgres, GoTrue,
PostgREST, Kong, Mailpit, Realtime; production's image versions), `supabase/migrations`
is applied with psql the way `migrate-db.sh` does it, the E2E role logins and
one song are seeded, then `npm run test:rls` runs with the same assertion the
self-hosted job had. About 5.5 min per run, no queue; a fresh database per run,
so a cancelled run leaves nothing behind for the next one. No secret, no
`vars`, `contents: read`, no self-hosted runner — so forks and Dependabot may
run it; keep it that way. The job summary records the minutes (stack vs
tests). The pilot's measurements: `docs/manual-tests/2026-12-07-ci-rls-hosted-pilot.html`.

Way back: `gh workflow run e2e.yml --ref <branch>` runs the old job
(`RLS policies (elite, manual)`) against the dev stack. To make it the
required check again, give it back its name and `if:` in `e2e.yml` and rename
the job here in the same commit — never two `RLS policies` jobs at once.

`check:workflow-runners` (ci.yml) fails any `runs-on` other than a standard
x64 Linux label (`ubuntu-latest`, `-26.04`, `-24.04`, `-22.04`) or a
self-hosted set: larger runners are billed even on a public repo.

## `flows-hosted.yml` — `Core flows (Desktop Chrome)` on a hosted runner (since 2026-12-08, #3061)

Same triggers, trust model and stack recipe as `rls-hosted.yml` (change both
together). After the migrations it seeds only the four role logins
(`scripts/test-stack/e2e-accounts.sql`, a random per-run password handed to
Playwright as `TEST_*_PASSWORD`), builds and starts the app with the
self-hosted job's own functions (`scripts/e2e-remote/app-server.lib.sh`,
port 3300) and runs `npm run test:flows` with `playwright.remote.config.ts`,
no fail-fast and the strict leak check. App mail goes to the stack's Mailpit
with `STUDENT_EMAILS_ENABLED=true`, so the four mail-delivery steps run here
(they skip on the self-hosted job). `TZ=Europe/Warsaw` gives the browser the
self-hosted runner's clock (the server renders in that zone). No third-party
key is set. The job summary
has a pass/fail/skip row per flow and the minutes per step; on failure the
Playwright report, traces and `server.log` are kept for 3 days. About 6 min
per run, no queue.

`tests/flows/` F01–F12 are the definition of basic full functionality
(`tests/flows/README.md`); every PR runs them, never fail-fast. Way back:
`gh workflow run e2e.yml --ref <branch>` runs `Core flows (elite, manual)`
against the dev stack; to make it the PR check again, give it back its name
and `if:` in `e2e.yml` and rename the job here in the same commit.

## `deploy-db.yml` — each branch's migrations to its own database

One database per long-lived branch (2026-11-15): a push to `dev` migrates
`StrummyDevelopment`, a push to `test` migrates `StrummyTest` (the anonymised
copy of production) and then replays `test`'s migrations to prove the two
agree, a push to `main` migrates production (after a `pg_dump`) and replays
`main`'s migrations against it. `scripts/e2e-remote/migrate-db.sh` plans
pending files against `strummy_ops.applied_migrations` on each stack.
Destructive files apply on their own on dev (dumped first) and test; before
production they route to `migrate-approved`, which waits on the
`production-db` environment's required reviewer. **"DB ready for production"**
is the job Vercel's Deployment Checks wait for before aliasing a production
build — rename it in both places or neither. Rules: `.claude/rules/migrations.md`.

Triggers: push to `dev`/`test`/`main`, hourly on `main` (fallback for a merge
made with a `GITHUB_TOKEN`, whose push starts no workflow), manual dispatch (`gh workflow run deploy-db.yml --ref
dev` catches dev or test up). Runs of one branch queue; different branches run
side by side.

The script refuses more than 10 pending files, in the plan already, so that
nobody approves a run that cannot succeed. Files the push itself brought do not
count: a release may carry any number. A larger backlog of earlier pushes (their
run failed or was never approved) is run by hand with the number the refusal
prints: `gh workflow run deploy-db.yml --ref <branch> -f max_pending=<n>`.

One-off setup when a stack's bookkeeping is empty or behind:
`bash scripts/e2e-remote/migrate-db.sh <dev|test|prod>
baseline <last version already applied by hand>` on `uwh`.

## `e2e-test.yml` — the suite on `test`, against StrummyTest

Daily at 12:00 Europe/Warsaw, dispatched by the `uwh` timer `strummy-e2e-test.timer`
(`scripts/ops/nightly-e2e/`; GitHub ran the old 02:47 UTC cron 11–16 h late), and on
dispatch (`gh workflow run e2e-test.yml --ref dev` before a
test → main PR): checks out `test`, provisions `.env.local` with
`scripts/test-stack/e2e-env.sh` (every Supabase name → StrummyTest, no
production value), runs every spec on Desktop Chrome without fail-fast, and
posts the commit status **E2E on StrummyTest** on the `test` commit — the head
of a test → main PR. Report on the run's summary page and in the
`e2e-test-desktop-chrome` artifact. Setup and accounts: `scripts/test-stack/README.md`.

## `review-gallery.yml` — screens of `test` beside `main`

After `Deploy DB` succeeds on `test`, when the test → main PR is opened, and on
dispatch (`gh workflow run review-gallery.yml`, `-f force=true` to re-render).
Builds `main` and `test` on uwh, serves both against StrummyTest, signs in as
people from the copy and captures each main screen on both at the same moment
(`tests/review/`, opt-in config `playwright.review.config.ts`). The gallery —
changed and broken screens first, with the differing pixels marked — is served
on the LAN only (`http://192.168.1.75:9877/<sha>/`) and filed as the `screens`
section on the PR's review page in home-ops. Details: `scripts/review/README.md`.

## `review-backend.yml` — backend changes of `test` against production

Same triggers as `review-gallery.yml`, on the light runner, in seconds.
Inventories production's and StrummyTest's public schema (catalog queries,
read-only) and writes what the merge adds, changes and drops — tables, columns,
functions, triggers, RLS policies, indexes, constraints, types — plus the
migrations `main` lacks with `migrate-db.sh classify`'s verdict. Filed as the
`backend` section on the PR's review page and printed on the run's summary
page. Details: `scripts/review/README.md`.

## `release-tag.yml` — a tag and a GitHub Release per push to `main`

`release-YYYY-MM-DD` (Warsaw date; `-2`, `-3` for more the same day) on the
pushed commit, notes generated from the PRs since the previous `release-*` tag.
Re-running it for a tagged commit does nothing. It gates nothing: the deploy
waits only for "DB ready for production". Logic: `scripts/ci/release-tag.sh`.

## Operational notes

- Secrets/config for the self-hosted jobs live on the runner host
  (`~/.strummy-e2e/.env.local`), never in the repo.
- The self-hosted runner executes repo code on a home machine holding dev
  **and** prod Supabase keys — the `guard` job is what keeps fork/Dependabot
  PRs off it now that the repo is public. Fork runs need approval for **all**
  outside contributors (repo setting, since 2026-11-13); never approve a fork
  run that touches `.github/` or `scripts/` — a fork's workflow file can drop
  the guard.
- Deploys are Vercel Git-integration, not Actions. `vercel.json` builds only
  `main` (production) and `test` (preview); `dev` and PR branches get no
  Vercel build since 2026-11-22 (Hobby limit: 100 deployments a day).
- Dependabot: `../dependabot.yml` (npm root + `mcp/strummy-server` +
  github-actions, monthly, grouped: `next` + `eslint-config-next` together,
  other minor/patch updates in one PR). npm majors are ignored: bump them as a
  separate task. Security fixes ignore the schedule and that rule.
