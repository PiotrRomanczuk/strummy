---
created: 2026-07-18
updated: 2027-01-02
---

# Implementation Roadmap

The ordered plan across every open gap in the blueprint. Each item is one line + a pointer to its
agent-executable brief in the owning domain doc. **No statuses here** — the vault
(`1-Projekty/Strummy/Strummy.md`) tracks what's in flight and done; when a gap ships, delete its
brief and its row here.

**Ordering principle** (grill-locked 2026-07-18): the self-host launch is the critical path — the
5 real students are the forcing function. v1 = trust pass: only correctness/honesty work ships
before launch; new student-facing features wait for real usage (v1.1). Debt interleaves only
where it de-risks launch.

## Dependency picture

```
T0 coverage gate ───────── SHIPPED 2026-07-27 · CI restored ─────────────┐
   3 core files were below their 100% locks, so `npm run test:ci`        │
   exited 1 and no workflow could be green. Fixed, and                   ▼
   .github/workflows/ci.yml now runs the gates on PRs and main.  regression safety
                                                                         │
T1 launch (92-runbook) ─── gates student #1 ──────────────┐              ▼
   Code-side riders all shipped; what remains is not      ▼         safe to ship
   code — UPS, uptime monitor, cutover, invite the 5. 5 students live
T2 v1 trust fixes ──────── drained 2026-07-27 by the click-through audit (30 fixed,
                           3 closed on inspection), reopened 2026-07-28 by the
                           DASH-* backlog audit — 8 items, 3 left.
T3 v1.1 parking lot ────── gate did not hold — 5 items shipped early (see T3)
T4 debt ────────────────── 3 items remain
T5 parked/backlog ──────── 4 items remain
```

_Shipped 2026-07-27: the coverage gate is green and CI is back — one job (lint → typecheck →
`test:ci` → integration → build) on PRs and pushes to `main`, no schedule, no matrix. With that
cleared, **T1 is the critical path again**, and it is blocked on hardware and on five people's
email addresses rather than on code._

## Tranche 1 — Self-host launch (blocked on hardware + people, not code)

Procedure + hard gates: [92-launch-runbook.md](92-launch-runbook.md). Summary order:

1. P3 remaining: UPS + pull-the-plug test · external uptime monitor
2. P4 cutover: auth `config.toml` → OAuth to Production → Vercel env repoint → smoke →
   RLS cross-role suite vs StrummyProd
3. P5: dry-run throwaway student → invite the 5 real students

**DB-side fixes on the cutover window** (apply to StrummyProd while it has zero users — each
is a migration + test, small).

_Shipped 2026-07-19: PRA-1 (practice aggregate/undo triggers fixed + PRA-1 RLS-real test green
against live dev DB), NOT-1, ASG-3. Tranche 1's remaining scope is now purely the launch
procedure above (P3–P5), not code._

## Tranche 2 — v1 trust fixes (branch work, any time)

Correctness and honesty on surfaces students/teacher already use. No new features.

Reopened 2026-07-28 by the DASH-\* backlog audit — briefs in
[94-dash-backlog-audit.md](94-dash-backlog-audit.md#live-defects-found-while-verifying):

| ID    | Gap                                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------- |
| IDA-6 | User-list status filter offers four values the enum rejects; the error is swallowed to an empty list |
| CAL-4 | Calendar webhook button is one-way and mints duplicate channels on repeat click                      |
| LES-6 | `/api/lessons/schedule` queries `teacher_availability`, which exists in no migration                 |

_Shipped 2026-11-13: ASG-6 — an admin's `/dashboard/assignments` lists every teacher's assignments
(as RLS always allowed) instead of only the ones the admin set; teachers and students are scoped as
before._

_Shipped 2026-11-01: ADM-8 — `/api/cohorts/analytics` authorizes off the `is_admin`/`is_teacher`
flags instead of a nonexistent `profiles.role` column: admins and teachers get data instead of a
404, students get a 403. (ADM-5/6/7 had already shipped 2026-08-01 in #620, which deleted all three
routes; their rows here were stale and are removed with this one.)_

Added 2026-08-15 by the skills-domain audit — briefs in
[11-skills-assessment.md](11-skills-assessment.md#gaps--planned-work). The first is an honesty
gap on data the student already has the RLS grant to read:

| ID    | Gap                                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------- |
| SKL-1 | Student cannot reach their own skill checklist — read-only UI exists, no route into it but a guessed URL    |
| SKL-2 | Teacher nav "Skills" sits in the "Students" group but opens the chord-quiz hub, a different domain          |
| SKL-3 | `student_skills.notes` is written by the action but never passed by a caller nor rendered — surface or drop |

_Shipped 2026-07-27 (third pass — admin role, same branch): **sign-out never actually signed anyone
out** — the session is an SSR **cookie**, so `supabase.auth.signOut()` in the browser cleared
localStorage and left it intact; middleware kept seeing a valid session and bounced the user back,
meaning the next person on a shared machine was still signed in. Replaced with a server route
handler (`app/auth/signout/route.ts`) reached by plain navigation, verified by the cookie actually
disappearing · **the DB badge lied about which database you're on** — the host was hardcoded to
`localhost:54321` (the PRODUCTION port on this setup) while the app was on `192.168.1.75:55321`;
now sourced from `useDbConnection()`. Also verified: admin data scope (452 lessons across all
teachers, admin-only Teacher column) and pagination at scale (page 8 of 8 = exactly 32 rows)._

_Shipped 2026-07-27 (second pass — the thirteen gaps the first pass left open, same branch):
lessons list paginated (LES-4 — page 2+ were unreachable) · "Schedule lesson" from a student page
now carries the student (LES-5) · `999d` practice sentinel replaced with "never / no practice
logged yet" (PRA-4) · student-facing assignment copy de-teachered (ASG-5) · inbox given a sidebar
entry (NOT-4 — `NOTIFICATION_ITEM` was exported but mounted nowhere) · nested `<button>` in the
chat conversation list flattened (AIA-3) · nav active-state now defers to the most specific sibling
so only one item highlights, chips wrap instead of clipping (AIA-4) · student nav "My Songs" →
"Song Library" (SNG-6 — the route is the whole library) · `Select` triggers render their label
explicitly (UIX-1) · `--accent` retuned from crimson to a subtle gold surface so dropdown
highlights stop reading as destructive (UIX-2)._

_Also found and fixed during that pass (not previously filed): every AI call still failed after the
`:free` fix because the chat path set **no** `max_tokens` and OpenRouter reserved the model's
65536-token maximum — capped at 2048, and **AI now works end-to-end** · date/time rendering pinned
to an explicit locale in 11 components (a bare `toLocaleDateString()` follows the runtime's locale
and was throwing a React hydration error on every repertoire card)._

_Closed on inspection, no code needed: **NOT-5** ("Enable All" reads off while children are on) —
correct behaviour; two preferences in other categories genuinely were off, and the switch spans all 17. A count ("15 of 17 on") was added so it can't be misread again. **ADM-4** (API-keys table forces
page scroll) — measured: the table scrolls inside its own `overflow-x: auto` container (715px in a
622px wrapper) and the page does not scroll horizontally at all. **THY-2** (theory unreachable) —
it was left out of the menu on purpose then; back in it since 2026-12-30 (#4269)._

_Shipped 2026-07-27 (first pass, click-through audit, branch `fix/teacher-audit-findings`): lesson
status filter matched nothing (upper-case column vs lower-case param) · filter chip counts derived
from the truncated result set (new `getLessonsBreakdown`) · "Repeat weekly" silently discarded
duration/format/notes/status · all AI features dead on retired OpenRouter `:free` slugs (single
`resolveOpenRouterModel` normaliser; **now bills the paid tier**, opt-out via
`OPENROUTER_ALLOW_PAID=false`) · a student could mint a live API key (UI gate + server-side guard) ·
sign-out hung forever with no timeout, all roles · AI Chat failed silently with an empty bubble ·
student saw their own name as the lesson counterparty · teacher could start an assigned chord drill
but never save it · "Schedule post" accepted a fully empty form · homework "+ Add" dropped the
lesson's student · edit-lesson badge read "4/3" · two empty states pointed at controls/screens that
don't exist · dev quick-login constant had drifted from the dev DB._

_Shipped 2026-07-19: IDA-3 (LockedAccountsCard mounted on the admin dashboard), ADM-1
(SystemLogsTable restored at `/dashboard/logs`), CAL-2 (calendar un-hidden from nav — not in
`CORE_LOOP_HIDDEN_ITEMS`), LES-1/LES-2/IDA-5/ASG-1 (stub routes deleted), NOT-2 (inbox/bell
paths unified onto `in-app-notification-service.ts`)._

## Tranche 3 — v1.1 parking lot

The original rule (grill 2026-07-18) was: build nothing here before the 5 students have produced
usage data.

**The gate did not hold, and that is worth recording honestly.** Between 2026-07-19 and
2026-07-23 five T3 items shipped while the launch itself had not happened — so "wait for real
usage" was never actually tested as a policy. What made each of them ship was not usage data but
cheapness: in every case the schema, the actions and the RLS already existed, and only a surface
was missing, so the cost of building was hours rather than days.

| ID            | Shipped    | What made it ship early                                                |
| ------------- | ---------- | ---------------------------------------------------------------------- |
| IDA-4         | 2026-07-19 | Rode along with the Tranche 2 sweep — one query + one card             |
| CHT-1 / CHT-2 | 2026-07-22 | Skills hub + due-count nudge; SRS already worked cold                  |
| ASG-4         | 2026-07-22 | Assignable chord drills — reused the existing optional-link pattern    |
| PRA-3         | 2026-07-23 | Teacher practice view — arrived inside the health-aware student detail |

**Standing decision**: the gate stays for anything that needs _new schema_ or that adds a
student-facing surface with no teacher-visible result — that is what it was protecting against.
It does not apply to finishing a surface over machinery that already ships. Achievements and
streaks remain the clearest case of genuinely gated work: no schema exists, and it should not be
designed before real practice history exists to look at.

Still open:

| ID      | What                                                                              | Brief                         |
| ------- | --------------------------------------------------------------------------------- | ----------------------------- |
| PRA-2   | Tempo ladder (BPM logging already ships; the ladder view is the feature)          | [04](04-practice-progress.md) |
| THY-1   | Theory LMS activation — in the menu since 2026-12-30; what is left is content     | [05](05-chords-theory.md)     |
| SNG-1…4 | Song requests UI · SOTW student card · Spotify match review · song-sections write | [03](03-songs-repertoire.md)  |
| SKL-4   | Student self-assessment — new schema + new student surface; genuinely gated       | [11](11-skills-assessment.md) |
| SKL-5   | Assess skills from the lesson write-up instead of a separate tab                  | [11](11-skills-assessment.md) |
| SKL-6   | Notify the student when a skill is marked mastered (depends on SKL-1)             | [11](11-skills-assessment.md) |
| —       | Achievements / streaks — no schema; design after usage                            | [04](04-practice-progress.md) |

SKL-4 is the clean test the Tranche 3 gate was written for: it needs new schema **and** adds a
student-facing surface, so the standing decision applies without argument. SKL-1 does not — it
finishes a surface over machinery (RLS grant, read-only UI) that already ships.

## Tranche 4 — Debt

| ID / item | What                                                                          | Where                      |
| --------- | ----------------------------------------------------------------------------- | -------------------------- |
| Repo      | (T0 and CI restoration shipped 2026-07-27 — see the note below)               | —                          |
| Cloud     | Decide Cloud project's fate (reconcile or retire) after cutover proves stable | [92](92-launch-runbook.md) |

_Shipped 2026-07-19: AIA-1 (Ollama fallback model pinned, `ai-agents-e2e` repaired), SNG-5
(`student_song_progress` dropped), IDA-1 (`user_settings` retired), LES-3/CAL-3 (recurring
lesson creation wired + recurring-import dedupe tested against the real DB), Hooks
(`useAIStream`/lesson-form hooks both now under the 150-line rule), and the Lighthouse
audit/Bruno drift audit/Jest quarantine drain parts of "Repo" (quarantine mechanism removed
from `jest.config.ts` entirely)._

## Tranche 5 — Parked / backlog

Marketing tooling and admin niceties; revisit when the need is active, not before.

| ID            | What                                                           | Brief                           |
| ------------- | -------------------------------------------------------------- | ------------------------------- |
| CNT-2 / CNT-3 | Content scheduling + metrics surfaces                          | [09](09-content-production.md)  |
| CNT-4         | Backfill the real TikTok channel as seed data for the pipeline | [09](09-content-production.md)  |
| NOT-3         | Admin notification analytics dashboard                         | [07](07-notifications-email.md) |

_Shipped 2026-07-19: CNT-1 (ProductionTab re-enabled), ADM-2/ADM-3 (dead audit_log read
dropped · debug dashboard mounted), AIA-2 (`is_helpful` feedback buttons wired), ASG-2
(assignment_history surfaced as a detail timeline), IDA-2 (avatar storage upload)._

## Tranche 6 — Owner-value threads added 2026-10-13 (active, after Core flows)

Two threads the owner asked for once the Core flows suite went 50/50 (2026-10-12). Neither is
blocked on users; both are blocked on the owner decisions listed in their docs' Open questions.

**A. Billing & payments: lesson packages + inFakt** — domain doc
[12-billing-payments.md](12-billing-payments.md). A student buys a prepaid package, every held
lesson takes one off the balance, the invoice and the payment link come from inFakt. Stripe is
deferred (owner decision 2026-11-12).

| ID     | What                                                                                    | Gate                              |
| ------ | --------------------------------------------------------------------------------------- | --------------------------------- |
| BIL-11 | inFakt invoice per package, payment link, `invoice_paid` webhook + daily reconciliation | inFakt account ready · BIL-7      |
| BIL-7  | Accountant: VAT rate or exemption, invoice vs pro-forma                                 | **before the first real invoice** |
| BIL-6  | Recurring tuition (needs Stripe)                                                        | parked — owner decision           |
| BIL-8  | Strummy charging teachers (SaaS)                                                        | parked — no pricing model         |

_Shipped 2026-11-13: BIL-9 — billing tables, read-only RLS, RLS tests._
_Shipped 2026-11-14/15: BIL-10 — balance trigger, price list, billing settings, the teacher's "Rozliczenia" tab (sell, record a payment, withdraw)._
_Shipped 2026-11-15: the family side of BIL-12 — `/dashboard/billing` for students and parents, student home card, real parent billing card._
_Shipped 2026-12-25: BIL-12 notifications — payment request and reminder, payment received, lessons running out._
_Withdrawn 2026-11-12: BIL-1 … BIL-5 (Stripe invoices billed monthly in arrears)._

**B. Recording motivator fed by lesson transcripts** — briefs in
[09-content-production.md](09-content-production.md#gaps--planned-work).

| ID    | What                                                                                              | Gate                 |
| ----- | ------------------------------------------------------------------------------------------------- | -------------------- |
| CNT-6 | Transcript song-miner agent → review list → `lesson_songs` / `recording_queued_at`                | privacy q.           |
| CNT-7 | "Do nagrania" board + teacher-home motivator card (count, month, oldest, streak)                  | — (queue cols exist) |
| CNT-8 | Recording → lesson draft (songs, notes, homework, skills) reviewed and applied on the lesson page | —                    |

_Shipped 2026-10-14: CNT-5 — `lesson_transcripts` table, `POST /api/transcripts/ingest`
(teacher/admin, API key or cookie), read-only transcript card on the lesson page._

**C. Data-quality profiles** — brief in
[10-admin-observability.md](10-admin-observability.md#gaps--planned-work).

| ID    | What                                                           | Gate |
| ----- | -------------------------------------------------------------- | ---- |
| ADM-9 | Lesson and student profiles on `/dashboard/admin/data-quality` | —    |

_Shipped 2026-10-21: song data-quality profile, fix queue and song-page score card._

**D. Data from song analyses (song2logic)** — notes in
[03-songs-repertoire.md](03-songs-repertoire.md#gaps--planned-work). Machine sources draft, the teacher
decides: nothing overwrites a filled field. No open gap; the next step is data, not code (Chord ID for the
songs reviewed by `analyze` alone).

_Shipped 2026-11-13: SNG-7 — `song_analysis_sources` and the loader of song2logic chord reviews._
_Shipped 2026-11-13: SNG-8 — chord review queue, "Chord sources" card, empty-field fill._

**E. Lab: the owner's private data hub** — brief in
[03-songs-repertoire.md](03-songs-repertoire.md#gaps--planned-work). Local-only (the Mac with
`PRIVATE_DATA_DIR`), admin-only, never deployed with data.

| ID     | What                                                                     | Gate |
| ------ | ------------------------------------------------------------------------ | ---- |
| SNG-11 | Source browser → one page per song → tab library with an alphaTab player | —    |

**E. Song transcriptions from song2logic** — briefs in
[03-songs-repertoire.md](03-songs-repertoire.md#gaps--planned-work).

| ID     | What                                                                                                                   | Gate   |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ------ |
| SNG-12 | `song_transcriptions` + loader + staff piano-roll card (bass line, vocal melody)                                       | —      |
| SNG-13 | Admin repertoire statistics: coverage, data quality, Strummy vs recording, songs, context, progressions, arrangement   | SNG-12 |
| SNG-14 | Fill an empty tempo, key or chord list from the recording, confirmed per value                                         | SNG-13 |
| SNG-15 | AI proposals (genre, level, artist) from a home machine, accepted by an admin                                          | SNG-13 |
| SNG-16 | `song_segments` + loader + staff song map card (parts, chords and loops, drum groove, bass riff)                       | SNG-12 |
| SNG-17 | Interactive song card: YouTube clock, parts, chords in time, strum grid, backing track, teacher approval, student view | SNG-16 |
| SNG-18 | Teacher's recordings: YouTube / TikTok links with a kind, YouTube played on the song page                              | —      |
| SNG-19 | The owner's recording path: beginner steps in order, passed by his own recordings, the next one on top                 | SNG-18 |
| SNG-20 | Our own exercises in code, loaded into every database by key                                                           | —      |

Suggested order: CNT-7 (one afternoon, no AI, no schema) → BIL-11 (after the BIL-7
answers) → CNT-6 → CNT-8.

## Cross-cutting — SaaS hygiene (external benchmark, 2026-07-20)

From benchmarking Strummy against a generic Supabase + Next.js SaaS starter
([Razikus/supabase-nextjs-template](https://github.com/Razikus/supabase-nextjs-template)). These
are table-stakes the template bundles that Strummy skipped — **not** grill-locked, so the owner
decides placement against the launch critical path. Full briefs:
[reference/SAAS_HYGIENE_BENCHMARK.md](reference/SAAS_HYGIENE_BENCHMARK.md).

| ID    | What                              | Priority | Brief                                                              |
| ----- | --------------------------------- | -------- | ------------------------------------------------------------------ |
| HYG-1 | MFA (TOTP 2FA) enrollment         | high     | [benchmark](reference/SAAS_HYGIENE_BENCHMARK.md) (→ IDA on pickup) |
| HYG-2 | Legal pages + GDPR cookie consent | high     | [benchmark](reference/SAAS_HYGIENE_BENCHMARK.md) (→ IDA on pickup) |
| HYG-3 | i18n (Polish locale pilot)        | medium   | [benchmark](reference/SAAS_HYGIENE_BENCHMARK.md)                   |
| HYG-4 | Generic file-storage UX           | parked   | [benchmark](reference/SAAS_HYGIENE_BENCHMARK.md)                   |
| HYG-5 | Native mobile (Expo) companion    | backlog  | [benchmark](reference/SAAS_HYGIENE_BENCHMARK.md)                   |

## Open questions (cross-doc index)

Each domain doc keeps its own `## Open questions`; the grill-worthy ones as of 2026-07-18:
student-facing AI ever (08) · `drive_files`/`song_videos` unification (09) ·
streak/achievement design set (04) · `chord_id` orphan risk (05) · ComingSoonCard vs trust pass
(03).

Added 2026-08-15 from [11](11-skills-assessment.md): which baseline is authoritative for
`skills`/`student_skills` (they are missing from the cloud snapshot — **check before writing any
SKL migration**) · does `student_skills` overlap `student_repertoire.current_status` · is
`advanced` a real tier or an aspirational bucket · should the skill catalog ever be
teacher-editable.

From [12](12-billing-payments.md) (rewritten 2026-11-13): VAT rate or exemption basis for
lessons · invoice before payment vs pro-forma · whether inFakt's payment link offers BLIK ·
parent vs student as the invoice buyer · which calendar events count as lessons. From
[09](09-content-production.md): local-only LLM for transcripts that name people.
