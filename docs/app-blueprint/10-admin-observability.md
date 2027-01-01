---
created: 2026-07-18
updated: 2026-12-16
domain: Admin & Observability
tables:
  [
    audit_log,
    audit_log_2026_01,
    audit_log_2026_02,
    audit_log_2026_03,
    audit_log_2026_04,
    audit_log_2026_05,
    audit_log_2026_06,
    audit_log_2026_07,
    audit_log_2026_08,
    audit_log_2026_09,
    audit_log_2026_10,
    audit_log_2026_11,
    audit_log_2026_12,
    audit_log_2027_01,
    audit_log_2027_02,
    audit_log_2027_03,
    audit_log_2027_04,
    audit_log_2027_05,
    audit_log_2027_06,
    audit_log_2027_07,
    audit_log_2027_08,
    audit_log_2027_09,
    audit_log_2027_10,
    audit_log_2027_11,
    audit_log_2027_12,
    audit_log_default,
    system_logs,
  ]
maturity: mixed
---

# Admin & Observability

## Purpose

Everything the operator (owner-admin) uses to watch and run the system: the persisted log stream,
the (legacy) unified audit log, the cron job fleet, and the admin route surface. This doc is
deliberately a **disposition map** — most of this domain is scaffolding around a solo-operated
production stack, not product.

## Data model — disposition table

| Table                                      | Disposition              | Detail / action                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit_log` (parent, partitioned by month) | **live**                 | Who changed what, written by triggers only: `tr_audit_{profiles,lessons,assignments,song_progress}` (on `lesson_songs`) and, since 2026-12-30, `tr_audit_songs`. Whole row on insert and delete, changed columns on update. Admin reads all, anyone else only the rows they acted in. |
| `audit_log_2026_01` … `audit_log_2027_12`  | **live** (24 partitions) | Monthly range partitions of the above, months in UTC. Later ones are created at run time by `ensure_audit_partitions(6)` (dispatcher job `ensure-audit-partitions`), so schema checks leave `audit_log_YYYY_MM` out (`scripts/e2e-remote/schema-dump.lib.sh`).                        |
| `audit_log_default`                        | **live**, empty          | Catch-all partition. `create_audit_log_partition()` moves a month's rows out of it when that month's partition is created.                                                                                                                                                            |
| `system_logs`                              | **live**                 | Persisted warn/error stream (ADR 0003 Phase 2.5): level, prefix, message, request/user ids, context/error jsonb. Written by `lib/logger/supabase-destination.ts`; read by `app/api/admin/logs`.                                                                                       |

**Superseded-by**: live audit actually flows to the per-domain `*_history` tables —
`lesson_history`, `assignment_history`, `user_history`, `song_status_history` — documented in
their own domain docs (02, 06, 01, 03). Reference those; don't duplicate here.

**Audit functions**: `jsonb_diff(left, right)` returns the keys of `left` whose values differ
from `right` (used to store minimal old/new change sets); `tr_audit_*` classify the action
(`created/updated/deleted/status_changed/rescheduled/cancelled/completed/role_changed`) and insert
into `audit_log`. The actor comes from `audit_actor_id()`: the session's profile, else, for the
service role only, the profile named in the `x-strummy-actor` header. `createAdminClient()` sends
that header by itself inside `withApiAuth` and `runAction`; elsewhere pass `actorProfileId`. A row
without an actor is a job, a webhook, or a change GoTrue made (deleting a sign-in account).

**Partition upkeep**: `ensure_audit_partitions()` and the 2027 partitions come from migration
`20261216220000_audit_log_partitions_2027.sql` (2026-12-16). The dev stack also runs it monthly
through the pg_cron job `strummy-ensure-audit-partitions`.

## Required environment

`.env.example` is gitignored in this repo, so the observability env contract lives here.

| Variable                                | Where             | Effect if unset                                                                                                                                                                                          |
| --------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SENTRY_DSN`                | Vercel, runtime   | **Sentry initialises as a silent no-op.** Every `logger.error` → `captureException`, every error boundary, and the Vercel cron monitors report nowhere. `lib/env.ts` warns, but only into `system_logs`. |
| `SENTRY_AUTH_TOKEN`                     | Vercel, **build** | Source maps are not uploaded → production stack traces are minified and near-useless. Scope `project:releases`.                                                                                          |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | optional          | Browser tracing defaults to 0.1. Raise to 1 temporarily while chasing a regression.                                                                                                                      |
| `SENTRY_TRACES_SAMPLE_RATE`             | optional          | Same, for server + edge runtimes.                                                                                                                                                                        |
| `LOG_LEVEL`                             | optional          | `debug` in development, `info` in production.                                                                                                                                                            |
| `SYSTEM_LOGS_PERSIST`                   | optional          | Set to `off` to stop teeing warn/error into `system_logs`. Any other value, or unset, = on. Production only; dev never persists.                                                                         |
| `INGEST_URL` / `INGEST_TOKEN`           | optional          | `lib/observability/home-ops-log.mjs` emits are a silent no-op (currently the case in prod).                                                                                                              |

DSN and auth token both come from sentry.io → org `bmr-p0` → project `guitar-crm`.
`NEXT_PUBLIC_*` values are inlined at build time — **a redeploy is required** after adding
them; setting the var against an existing deployment does nothing.

**Audited 2026-07-29**: `NEXT_PUBLIC_SENTRY_DSN` was absent from Vercel entirely, so all
error tracking had been inert. If Sentry ever looks quiet again, check this first.

## Behavior & rules

- **Logging** — unified pino logger (ADR 0003); warn/error entries are tee'd to `system_logs`
  via `lib/logger/supabase-destination.ts`. Admin read API: `app/api/admin/logs/route.ts`
  (no UI consumer yet — see ADM-1). The destination uses the service-role client and is
  `server-only`, so `instrumentation.ts` attaches it on the Node.js server
  (`attachPersistStream`); the logger itself never imports it. Scripts (`tsx`) and Jest
  attach nothing and log to stdout only.
- **What the gates write** (`lib/auth/access-log.ts`, 2026-12-30). Every call through
  `withApiAuth` or `runAction` leaves one info line in the server log only: method and path or
  the action's name, result, duration, caller. A refusal (401/403) also leaves a warn line, so it
  reaches `system_logs`: once per client, path and status in ten minutes, with a count of what
  was left out (`lib/auth/refusal-throttle.ts`; the memory is per server instance). No body,
  query string or e-mail address; the IP address only when there is no profile to name.
- **`system_logs.profile_id`** is the caller's `profiles.id` (`profileId` in the log context).
  A batch refused over a wrong id is repaired and sent again (`lib/logger/system-log-rows.ts`).
- **`logger.error` accepts a context wrapper** — `log.error(msg, { error, ...ctx })` is
  unwrapped by `lib/logger/normalize-error.ts` (ADR 0003 amendment 2026-07-29). Before that,
  the 90 call sites using this shape persisted as `message: '[object Object]'`. Passing a real
  `Error` is still preferred — only that shape carries a stack into Sentry as an exception.
- **Audit read** — the admin dashboard's card reads `audit_log` through
  `lib/services/admin-audit-queries.ts` (last rows, without those that say nothing).
- **Cron auth** — every `/api/cron/*` route validates `verifyCronSecret` (`lib/auth/cron-auth`).
- **Cron graceful degrade** — individual `/api/cron/*` routes return 200 with an error payload
  rather than 500 (no paging on known-degraded states); missing-table conditions are detected via
  `isMissingTableError` (`lib/services/db-error-helpers.ts`) and skipped.
- **The dispatcher is the exception: it returns 500 when any job failed.** It is the fleet's
  single status signal, so an always-200 answer makes a broken run indistinguishable from a
  healthy one to any external prober. Deliberate no-ops are excluded upstream via `skipped`.
- **Dispatcher check-ins to a Sentry cron monitor** (`monitorSlug: cron-dispatcher`,
  crontab `0 6 * * *`, 30-min margin, `Etc/UTC`) — `in_progress` on entry, `ok`/`error` on exit.
  This is the **only** detector for the cron _not running at all_: a job that throws produces an
  exception Sentry captures, but a cron that never fires produces nothing, so the sole signal is
  a check-in that fails to arrive. Sentry alerts on the absence, which also covers "Sentry is
  misconfigured" — from Sentry's side both look identical.
  **The upserted crontab must match `vercel.json`**, or the missed-window is computed from the
  wrong cadence and the monitor either never alerts or alerts daily.
  No check-in is recorded on a failed `verifyCronSecret`, so an unauthenticated caller cannot
  suppress the missed-check-in alert by hitting the URL.
  `automaticVercelMonitors: true` in `next.config.ts` does **not** cover this — it does not
  instrument App Router route handlers, which is every route in this app.
- **Two health endpoints, deliberately** — `/api/health` is **admin-only** (401 without a
  session) and reports per-service names, latency, raw error strings and the cron registry; it is
  a diagnostic for a human on `/dashboard/admin/debug`, not a monitor, because nothing external
  can authenticate to poll it. `/api/health/live` is **unauthenticated** and returns a single
  reachability bit: `200 {status:'ok'}` when the app serves _and_ its database answers, `503`
  otherwise (`unconfigured` counts as down — in production a missing URL/key is an outage).
  It exists so an outside prober (Uptime Kuma on the Pi) can watch the app, which is also the
  only signal that survives the whole Vercel deployment being down. It must **never** forward
  the checker's `message` — that carries raw error text including LAN hosts and ports; a test
  asserts the response has exactly the keys `status`/`database`/`checkedAt`.
  A plain "is the URL up" check is not a substitute: Next happily returns 200 for a shell page
  with a dead database behind it.
- **Dispatcher pattern** — Vercel Hobby allows one cron, so `vercel.json` schedules **only**
  `/api/cron/dispatcher` (daily 06:00 UTC) and it invokes every other job in-process
  (day-of-week gating for weekly jobs). Individual routes remain directly callable. There are
  no direct per-route crons and no GitHub Actions triggers — every job's real cadence is the
  dispatcher's.
- **Registry must match the dispatcher** — `lib/health/cron-registry.ts` feeds the debug
  dashboard. It carried per-route schedules that stopped being true when `3d2f1c25` collapsed
  the fleet, so the dashboard advertised a 15-minute notification queue that ran daily.
  Entries now carry a `trigger` (`vercel-cron` / `via-dispatcher` / `manual`) and the
  dispatcher's effective schedule. Keep it in sync with `buildDailyJobs` / `buildWeeklyJobs`.

### Cron job catalog (15 routes in `app/api/cron/`)

All run via the dispatcher at daily 06:00 UTC unless noted.

| Job                          | Trigger                | Does                                                                      |
| ---------------------------- | ---------------------- | ------------------------------------------------------------------------- |
| `dispatcher`                 | **vercel cron**, 06:00 | Runs all jobs below in-process; weekly jobs gated by day-of-week          |
| `daily-report`               | via dispatcher         | Admin song report email (`sendAdminSongReport`)                           |
| `drive-video-scan`           | via dispatcher         | Scan Drive for new videos → `song_videos` + admin notify (doc 09)         |
| `lesson-reminders`           | via dispatcher         | Enqueue `lesson_reminder_24h` notifications (doc 02/07)                   |
| `assignment-due-reminders`   | via dispatcher         | Enqueue `assignment_due_reminder` (doc 06/07)                             |
| `assignment-overdue-check`   | via dispatcher         | Flag overdue assignments + `assignment_overdue_alert` (doc 06/07)         |
| `calendar-sync`              | via dispatcher         | Poll all teachers' Google Calendars (`syncAllTeacherCalendars`) (doc 02)  |
| `update-student-status`      | via dispatcher         | Recompute student activity/pipeline status (doc 01)                       |
| `renew-webhooks`             | via dispatcher         | Renew/cleanup expiring Google Calendar webhooks (doc 02)                  |
| `process-notification-queue` | via dispatcher         | Drain `notification_queue` + retry failed (doc 07)                        |
| `cleanup-auth-events`        | via dispatcher         | GDPR: delete `auth_events` (emails + IPs) older than 90d (doc 01)         |
| `prune-system-logs`          | via dispatcher         | Retention for `system_logs`: warn 30d, error 90d                          |
| `ensure-audit-partitions`    | via dispatcher         | Create the missing `audit_log` partitions up to 6 months ahead            |
| `deletion-request-reminder`  | via dispatcher         | Mail to admins: deletion requests due in 7 days or past 30 (doc 01)       |
| `admin-monitoring`           | via dispatcher         | Notification failure/bounce/backlog checks + daily admin summary (doc 07) |
| `weekly-digest`              | via dispatcher, Sun    | Weekly progress digest emails (opt-in; doc 07)                            |
| `weekly-insights`            | via dispatcher, Mon    | Weekly insight emails to teachers                                         |

## UI surfaces

`logs` is in the menu for admins only; `song-stats`, `lesson-stats`, `chord-analysis` and `cohorts`
have no menu entry. Most admin pages below still render a **"Coming soon"
placeholder** (honest status: unbuilt-behind-a-route), but the first two shipped on 2026-07-19 —
this table claimed otherwise until 2026-07-30, contradicting the Gaps section right below it.

| Route                                                               | Status                                                                                                                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard/admin/debug`                                            | **mounted** — renders `components/debug/*` (AIGenerationsPanel, AIProviderPanel, AIQueuePanel, CronStatusPanel, DatabaseStatus, ServicesGrid); polls `/api/health`         |
| `/dashboard/logs`                                                   | **mounted** — `system_logs` viewer over `app/api/admin/logs`                                                                                                               |
| `/dashboard/admin/stats/{lessons,songs,chord-analysis}`             | placeholders — **unbuilt**                                                                                                                                                 |
| `/dashboard/admin/{spotify-connect,spotify-import,spotify-matches}` | placeholders — Spotify admin UIs **unbuilt** (doc 03 owns the pipeline)                                                                                                    |
| `/dashboard/admin/{notifications,drive-videos,documentation}`       | placeholders — **unbuilt** (docs 07 / 09 own the backends)                                                                                                                 |
| `/dashboard/admin/data-quality`                                     | redirect — the song report moved into `/dashboard/admin/repertoire-stats?view=quality` (2026-11-16, doc 03 SNG-13); `?rule=` kept. Lessons/students not scored yet (ADM-9) |
| Admin home cards                                                    | `/dashboard` admin view (platform metrics, pending invites, role switcher) — **mounted** (doc 01)                                                                          |

## Gaps & planned work

_Shipped 2026-07-19: ADM-1 (`system_logs` viewer at `/dashboard/logs`) · ADM-2 (legacy `audit_log` read dropped) · ADM-3 (debug dashboard mounted)._

_Shipped 2026-10-21: data-quality profile for songs — rule engine in `lib/data-quality/`
(weighted rules, critical cap 40, rules that do not apply are skipped), report at
`/dashboard/admin/data-quality` (fix queue ranked by weight × failing records, `?rule=` filter,
edit links) and an admin-only score card on the song page. Scored in TypeScript per request;
no table, no migration._

### ADM-9 · Data-quality profiles for lessons and students

- **Missing**: the report's Lessons and Students tabs are placeholders. Lesson data has
  status/date drift (`SCHEDULED` in the past, stray `IN_PROGRESS`, doc 02 open question) and
  student profiles all read `student_status='archived'` on prod (doc 01).
- **Approach**: reuse `scoreCollection()` with two new profiles beside
  `lib/data-quality/song-profile.ts`. Lesson rules: past `SCHEDULED` (critical), `IN_PROGRESS`
  older than a day, notes and ≥1 `lesson_songs` row for `COMPLETED` only, duration, title.
  Student rules (`is_student`, demo cohort excluded): name, email or `invite_email`,
  `skill_level`, `user_preferences.goals`, `start_date`, weekly slot, rate + billing cycle,
  `student_status` consistent with recent lessons.
- **Files**: `lib/data-quality/{lesson,student}-profile.ts`, `lib/services/data-quality-queries.ts`,
  a home for the lesson and student reports (the song report now lives in the repertoire statistics,
  2026-11-16), lesson and user detail pages.
- **Accept**: both tabs list real problems on dev; each row links to its edit page; unit tests
  cover every rule's applies/passes split.

## Test plan

- **E2E**: admin surface smoke lives under `tests/e2e/smoke/` + §A2 of `reference/E2E_JOURNEYS.md`
  (admin dashboard cards). Cron routes are backend journeys → Jest integration layer with
  `verifyCronSecret` fixtures, not Playwright.
- **Unit**: logger destination (`lib/logger/*` tests), cron auth, dispatcher job-result
  aggregation.
- **Ops checks**: `/cron-debugger` skill for job execution history; dispatcher response body
  reports per-job `status`/`durationMs`.

## Open questions

- ~~Dispatcher vs systemd timers post-cutover~~ — **resolved 2026-07-18: dispatcher stays.**
  The app remains on Vercel after cutover (only the DB moves), so Vercel cron keeps working
  unchanged. Revisit only if the app itself ever moves off Vercel.
- ~~Formal retention policy for `system_logs`~~ — **resolved 2026-07-29: warn 30d, error 90d**,
  enforced by `prune-system-logs` via the dispatcher. Error keeps the same 90-day window as
  `auth_events` (a full quarter of incident review); warn is mostly noise-with-a-pulse and
  earns a month.
- No unauthenticated liveness endpoint. `/api/health` is admin-gated, so the Uptime Kuma
  instance on the Pi cannot probe the app — site-down detection is currently manual. A
  `/api/ping` returning 200 + build SHA with no DB access would close this.
- ~~Cron failures reported as successes~~ — **resolved 2026-07-29.** Cron routes return
  200-with-error-payload by design, so `runJob` counted `{ success: false }` bodies as
  successes and logged nothing. It now inspects the body and `logger.error`s on a reported
  failure (`skipped: true` still counts as a deliberate no-op), which reaches `system_logs`
  and Sentry. Still open: nobody reads the dispatcher's own response, so a _whole-dispatcher_
  failure (timeout, cold-start crash) is still silent — that needs an external prober or a
  home-ops ingest emit.

## References

- ADR: `docs/adr/2026-05-17-0003-unified-logger-pino-backend.md`
- Code: `app/api/cron/*`, `app/api/admin/*`, `lib/logger/*`, `components/debug/*`,
  `app/dashboard/actions.ts` (`getAuditLogs`)
- Schema: `supabase/baseline/cloud_schema_2026-06-22.sql` (`audit_log*`, `system_logs`,
  `jsonb_diff`, `tr_audit_*`); drift notes in `00-overview.md` §Schema truth
- Live audit (the real one): `*_history` tables in docs 01, 02, 03, 06
