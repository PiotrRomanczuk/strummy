# Strummy — Engineering Challenges

**Date**: 2026-12-08 (moved out of the README; content written 2026-07 – 2026-10, agent list and counts refreshed 2026-12-08)
**Scope**: the problems in Strummy that needed architectural thinking, and what building them taught

This section highlights the problems that were genuinely difficult to solve — the ones that required architectural thinking, not just plugging in a library.

## 1. Multi-Provider AI Abstraction with Agent Registry

**Problem:** The app needs AI for 12 different tasks (lesson notes, assignments, song normalization, progress insights, etc.), each with different prompts, context requirements, and output formats. It must work with cloud LLMs (OpenRouter) in production and local LLMs (Ollama) in development, with seamless failover between them.

**Solution:** A provider factory with an `auto` mode that tries local-first and falls back to cloud. On top of that, a full agent registry where each agent (e.g., `lesson-notes-assistant`, `song-normalization`) has its own specification, validation, permission checks, per-role rate limiting (Admin: 100/min, Teacher: 50/min, Student: 20/min), context-fetching strategy, and analytics logging.

**The tricky part:** When AI is unavailable (both providers down, rate limit exceeded, or network issues), the system can't just fail — teachers are mid-lesson. Every agent has **fallback Markdown templates** that return structured, useful content so the UI never breaks. The queue manager handles batching with concurrency control, and streaming analytics track response quality in real-time to detect degradation before users notice.

The 12 registered agents (`lib/ai/agents/`):

| Agent                     | Purpose                                                                                         |
| :------------------------ | :---------------------------------------------------------------------------------------------- |
| Email Draft Generator     | Lesson reminders, progress reports, payment notices, milestone celebrations                     |
| Lesson Notes              | Structured teaching documentation from lesson observations                                      |
| Assignment Generator      | Personalized practice assignments based on repertoire + skill level                             |
| Post-Lesson Summary       | Session highlights, achievements, next steps                                                    |
| Student Progress Insights | Detects patterns: plateau students, sprinters, returners, genre-locked learners                 |
| Admin Dashboard Insights  | Business metrics: retention rates, scheduling optimization, revenue trends                      |
| Song Notes Assistant      | Teaching tips, technique focus, BPM targets per song                                            |
| Song Notes Enhancer       | Refines and expands existing song notes while preserving teacher intent                         |
| Song Normalization        | Data standardization for Spotify fuzzy matching pipeline                                        |
| Chat Assistant            | Conversational dashboard helper for teacher queries                                             |
| Lesson Transcript Draft   | Turns a recorded lesson transcript into a reviewable draft of songs, notes, homework and skills |
| Song Chord Extraction     | Extracts capo, strumming pattern, time signature and chord list from a pasted chord sheet       |

**Key files:** `lib/ai/provider-factory.ts`, `lib/ai/registry/`, `lib/ai/queue-manager.ts`, `lib/ai/streaming-analytics.ts`

---

## 2. Spotify Integration with Circuit Breaker Pattern

**Problem:** Spotify's API is rate-limited, tokens expire, and the service occasionally returns 5xx errors. The app needs to match hundreds of songs in a teacher's library against Spotify's catalog, where song titles in the DB are often typo-ridden, abbreviated, or use non-standard naming.

**Solution:** A production-grade HTTP client with:

- **Circuit breaker** — opens after 5 consecutive failures, auto-resets after 60 seconds, preventing cascade failures
- **Exponential backoff with jitter** — 1s, 2s, 4s... up to 32s max, preventing thundering herd on recovery
- **Rate limit awareness** — reads `Retry-After` header and waits the exact duration
- **Token lifecycle** — in-memory cache with 60-second expiry buffer, automatic refresh on 401
- **Request timeout** — 30-second `AbortController` to prevent hanging connections

**The tricky part:** Fuzzy matching. A song titled "Nthng Else Mttrs" needs to match "Nothing Else Matters" by Metallica. The solution chains an AI normalization agent (cleans the title) with multiple search query variants (up to 8 strategies per song), then scores results using Levenshtein-based string similarity with a configurable confidence threshold. The entire pipeline streams progress via SSE so teachers see real-time match results.

**Key files:** `lib/spotify.ts`, `lib/services/ai-song-matching.ts`, `lib/services/enhanced-spotify-search.ts`, `lib/utils/string-similarity.ts`

---

## 3. Event-Driven Notification Pipeline

**Problem:** Teachers need automated lesson reminders, assignment due dates, weekly digests, and student progress alerts — delivered via email or in-app, respecting user preferences, without spamming, and with resilience against email delivery failures.

**Solution:** A 6-layer event-driven architecture:

```
DB Triggers  -->  notification_queue table  -->  Cron processor  -->  Dual-channel router
                                                                       |           |
                                                                    Email       In-App
                                                                       |
                                                              Retry handler + Dead letter queue
                                                                       |
                                                                    Rate limiter
```

1. **PL/pgSQL triggers** fire on lesson/assignment/progress events, building JSONB payloads and inserting into `notification_queue`
2. **Priority queue** with `scheduled_for`, `max_retries`, and `retry_count` fields — drained using `FOR UPDATE SKIP LOCKED` to prevent concurrent cron workers from processing the same row
3. **Cron processor** drains the queue on schedule, routing each notification through user preference checks
4. **Dual-channel delivery** — email (20+ Nodemailer HTML templates in `lib/email/templates/`) or in-app (Supabase Realtime)
5. **Exponential backoff retry** with dead letter queue after max retries
6. **Rate limiter** enforces per-user and system-level caps

**The tricky part:** The 445-line trigger migration was the most complex single file in the project. Each trigger must construct the right template data, handle edge cases (lesson cancelled vs. rescheduled vs. moved to different time), and avoid duplicate notifications (30-minute deduplication window for lesson recaps).

**Key files:** `supabase/migrations_archive/033_notification_triggers.sql`, `lib/services/notification-service.ts`, `lib/email/retry-handler.ts`, `lib/email/rate-limiter.ts`

---

## 4. Row-Level Security at Scale

**Problem:** Three roles (Admin, Teacher, Student) with fundamentally different data visibility. A teacher should only see their own students. A student should only see songs assigned to them. An admin sees everything. This must be enforced at the database layer, not in application code — a single missing `WHERE` clause in any query shouldn't leak data.

**Solution:** RLS on every table — 199 policies across 62 tables in the July 2026 baseline, extended by the migrations since — using PL/pgSQL helper functions (`is_admin()`, `is_teacher()`, `is_student()`) that read from the JWT claims. The policies are layered:

- **Profiles:** Users see their own profile; admins see all
- **Lessons:** Teachers see lessons they created; students see lessons they're assigned to
- **Songs:** Teachers see all songs; students see songs only through a 3-table JOIN (`songs -> lesson_songs -> lessons`) — if a song isn't in any of their lessons, it's invisible
- **Assignments:** Scoped to teacher-student relationships
- **Audit log:** Only admins can read; writes are via `SECURITY DEFINER` triggers (bypasses RLS so the trigger can always write)

**The tricky part:** The student song visibility policy required a multi-table JOIN inside a policy expression, which PostgreSQL evaluates on every row access. Getting this performant required composite indexes and careful query planning. Additionally, soft-deleted songs had an RLS leak — deleted songs were still visible through the join until a dedicated migration fixed the policy to check `deleted_at IS NULL`. Student data isolation is proven by the RLS suite (`core-tables.rls.test.ts` and `classmate-isolation.rls.test.ts` in `lib/testing/rls/`).

**Key files:** `supabase/baseline/` (canonical schema), `supabase/migrations_archive/022_rls_policies.sql`, security audit migrations (`supabase/migrations_archive/20260224_*`)

---

## 5. Bidirectional Google Calendar Sync with Conflict Resolution

**Problem:** Teachers manage lessons in Strummy but live in Google Calendar. Changes can happen on either side. A bulk historical import of months of past lessons needs to stream progress to the UI without blocking.

**Solution:**

- **OAuth2 flow** with token refresh for each teacher
- **Webhook subscriptions** with automatic renewal via cron job, validated by `X-Goog-Channel-Token`
- **SSE streaming** for bulk imports: month-chunked pagination of Google Calendar API (250 events/page), streaming events like `init`, `month_start`, `event_imported`, `event_skipped`, `event_error`, `complete`
- **Conflict resolver** that handles the classic sync problem: what happens when a lesson is modified in both Strummy and Google Calendar between syncs?
- **Cancellable streams** — a `DELETE` endpoint accepts a `syncId` to abort an in-progress import, with ownership verification

**The tricky part:** The `ReadableStream` SSE implementation stores an `AbortController` per sync session in a module-level `Map`. When a user cancels, the controller is retrieved by `syncId` prefix, aborted, and cleaned up. Getting the streaming lifecycle right (especially cleanup on client disconnect vs. explicit cancellation vs. error) required careful engineering.

**Key files:** `app/api/calendar/sync/stream/route.ts`, `lib/services/sync-conflict-resolver.ts`, `app/api/cron/renew-webhooks/route.ts`

---

## 6. Security Hardening (Two Dedicated Audit Sprints)

**Problem:** A production app handling student PII with three auth roles, 8 external API integrations, and 132 API route handlers has a large attack surface.

**What was found and fixed (17+ tracked issues across two sprints):**

| Vulnerability                                        | Fix                                                                                                                                              |
| :--------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| IDOR in email unsubscribe links                      | Replaced plain `userId` with HMAC-signed tokens verified via `timingSafeEqual` (constant-time comparison to prevent timing side-channel attacks) |
| PostgREST filter injection in song search            | Parameterized all filter inputs                                                                                                                  |
| `getSession()` used in middleware (client-forgeable) | Migrated to `getUser()` (server-verified)                                                                                                        |
| Service role key exposed via `NEXT_PUBLIC_` prefix   | Moved to server-side only env vars                                                                                                               |
| Missing CSP headers                                  | Full Content Security Policy with Supabase, Spotify CDN, Google, Sentry allowlisting                                                             |
| RLS leak on soft-deleted songs                       | Added `deleted_at IS NULL` to student visibility policies                                                                                        |
| Unauthenticated debug routes in production           | Gated behind admin role check                                                                                                                    |
| Missing webhook token validation                     | Added `X-Goog-Channel-Token` verification                                                                                                        |
| N+1 queries in admin analytics                       | Replaced `select('*')` with explicit column lists                                                                                                |
| Rate limit TOCTOU race condition                     | Replaced two-step check-then-insert with atomic `INSERT` + `COUNT` in a single function — prevents concurrent requests from bypassing limits     |

**Key files:** Security audit migrations (`supabase/migrations_archive/20260224_*`), `proxy.ts` (CSP + security headers), `lib/auth/cron-auth.ts`, `lib/notifications/unsubscribe-token.ts`

---

## 7. Interactive Fretboard with a Computed Theory Core

**Problem:** Guitar teachers need an interactive fretboard that can light up any scale or chord, in any key, across all six strings — with interval labeling, root highlighting, and tap-to-identify note training — all computed client-side in real time. This requires music theory encoded as algorithms, not just data.

**Solution:**

- **Scale & chord engine** — any scale or chord on any root is generated by applying interval formulas over chromatic pitch math (`lib/music-theory/scales.ts`, `chromatic.ts`) — no hardcoded lookup tables
- **Board annotation** — `annotateBoard()` walks the 6-string × 12-fret grid, resolving every cell to its note, testing membership in the active scale/chord, and computing its interval name (R, b3, 5, ...) relative to the root
- **Display modes** — interval labels vs. note names, sharps vs. flats, hide non-scale notes, root highlighting
- **Tap to identify** — click any fret to name the note, turning the explorer into a lightweight trainer during lessons
- **Shared core** — the same `lib/music-theory` module powers the chord voicing diagrams on song pages, the chord quiz in the skills domain, and the progression analyzer below

**The tricky part:** Enharmonic correctness. The chromatic engine works in sharps internally, but a teacher reading the board in a flat key expects flats — every label goes through enharmonic formatting keyed to the selected accidental mode, while interval names must stay consistent (b3, never #2) regardless of how the note is spelled. An earlier UI generation also shipped Tone.js audio synthesis and CAGED shape overlays; they were deliberately retired (not half-ported) during the design-system consolidation (see section 10) — the theory core survived as the single source of truth.

**Key files:** `components/fretboard/Fretboard.tsx`, `components/fretboard/fretboard.helpers.ts`, `components/fretboard/useFretboardExplorer.ts`, `lib/music-theory/scales.ts`, `lib/music-theory/chromatic.ts`

---

## 8. Chord Progression Analyzer & Music Theory Engine

**Problem:** The song library contains hundreds of songs with raw chord data entered by teachers in inconsistent formats (CSV strings, Postgres arrays, shorthand like "Em7" vs "Emin7" vs "E-7"). The app needs to analyze these chords at scale — Roman numeral conversion, archetype detection (Pop I–V–vi–IV, Blues I–IV–V, Jazz ii–V–I), frequency distributions, and transition patterns — all computed from messy real-world data.

**Solution:** A layered computation engine:

1. **Chord parser** — normalizes CSV strings, Postgres arrays, and slash chords across 12 chord types. Ordered regex matching disambiguates overlapping patterns (e.g., "Cm" = C minor vs. "Cmaj7" = C major 7th)
2. **Roman numeral converter** — semitone-distance chromatic math maps any chord to its scale degree. Non-diatonic chords get accidentals (♭VII, ♯IV) via interval comparison against the key's scale tones
3. **Archetype detector** — matches progressions against 7 canonical patterns (Pop, Blues, Jazz ii–V–I, Andalusian, Canon, 50s, Minor) using Roman numeral subsequence comparison with tolerance for substitutions
4. **Chord voicings** — renders playable chord diagrams (used on song detail pages) from the same chord model that powers the analyzer
5. **Analytics aggregation** — frequency distributions, chord transition matrices (which chord follows which), and progression deduplication across the full library

**The tricky part:** The parser must handle teacher-entered chords where the same chord appears in many forms. Slash chords (G/B) need bass note separation before root analysis. The regex patterns must be evaluated in a specific order — longest match first — to avoid "Cmaj7" being parsed as "Cm" + "aj7". All of this runs client-side with memoized computations. (The standalone analytics dashboard is currently being rebuilt into the design system.)

**Key files:** `lib/music-theory/chord-parser.ts`, `lib/music-theory/roman-numeral.ts`, `lib/music-theory/progression-archetypes.ts`, `lib/music-theory/chord-voicings.ts`, `lib/services/chord-analytics.ts`

---

## 9. Student Repertoire State Machine

**Problem:** Song progress was tracked per-lesson (`lesson_songs` table), but a teacher needs a single canonical answer: "What's this student's status on this song?" Status must only advance forward (you can't un-learn a song), and each student needs per-song overrides — preferred key, capo position, custom strumming pattern — that persist across lessons.

**Solution:** A two-table architecture with a `BEFORE INSERT OR UPDATE` trigger cascade:

- **`student_repertoire`** — single source of truth per student-song pair: status, per-student config (key, capo, strumming), practice metrics, self-rating, priority flag
- **`lesson_songs`** — per-lesson entries linked to repertoire via `repertoire_id` FK
- **`SECURITY DEFINER` trigger** — on every `lesson_songs` insert/update: auto-creates the repertoire entry if missing, links the FK, uses `array_position()` against a status enum array for **forward-only status comparison** (new status must have a higher index than current), and stamps `started_at`/`mastered_at` milestone timestamps

**The tricky part:** The backfill migration had to merge data from two legacy sources (`lesson_songs` and an older progress tracking table) using `ON CONFLICT DO NOTHING` to handle overlaps. The trigger requires `SECURITY DEFINER` because it writes to `student_repertoire` from within a `lesson_songs` operation — without it, RLS policies on the repertoire table would block the trigger's writes depending on the calling user's role.

**Key files:** `supabase/migrations/20260718090400_lesson_songs.sql`, `supabase/migrations_archive/20260222000000_create_student_repertoire.sql`

---

## 10. One Design System Instead of Three

**Problem:** Ten months of fast solo iteration produced three coexisting UI generations, a version-switch mechanism to toggle between them, and hundreds of components that no route imported anymore. Every new feature paid a tax: which generation to build in, which patterns to follow, what to test.

**Solution:** A deliberate consolidation (July 2026). The **design system** — a warm, print-inspired aesthetic with a token layer (`app/design-tokens.css`) for spacing, color, dark mode, and interaction states — was chosen as the sole UI generation. Then the purge: **435 dead components, the version-switch machinery, and an entire prototype surface were deleted** in a single sprint. Each core domain now has exactly one component tree (`components/<domain>/`) that its pages import.

**The tricky part:** Deleting 435 components safely. Every candidate had to be proven unreferenced (no route imports, no re-exports, no test-only usage that masked a real dependency) before removal — automated import-graph analysis plus test-suite verification, not guesswork. The reward: the whole app now restyles from one token file, and features ship against one set of patterns.

**Key files:** `app/design-tokens.css`, `components/*/`, `docs/app-blueprint/00-overview.md` (UI generation policy)

---

## Skills Demonstrated & Growth Areas

This project pushed my abilities across multiple engineering disciplines:

| Skill Area                   | What I Built                                                                                                                                                                  | What I Learned                                                                                                                                                    |
| :--------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **System Design**            | Multi-layer architecture: App Router + Server Actions + REST API + background jobs + event-driven pipelines                                                                   | How to decompose a monolith into clear layers without over-engineering; when to use Server Actions vs. API routes vs. cron jobs                                   |
| **Database Engineering**     | 173 migrations over 9 months, a full schema re-baseline in July 2026, 130 migrations since; materialized views, PL/pgSQL triggers, atomic rate limiting, audit log partitions | Writing performant RLS policies (multi-JOIN in policy expressions), managing migration drift across environments, when and how to re-baseline a live schema       |
| **API Integration Patterns** | Circuit breaker, exponential backoff with jitter, token caching, SSE streaming, webhook lifecycle management                                                                  | Resilience engineering — building systems that degrade gracefully instead of failing catastrophically; handling every edge case in OAuth2 token lifecycle         |
| **Security Engineering**     | HMAC token signing, CSP headers, RLS audit, injection prevention, RBAC at 3 layers (DB/middleware/component)                                                                  | Thinking like an attacker — the IDOR and filter injection vulnerabilities were only found by systematically auditing every user-controlled input path             |
| **AI/LLM Integration**       | Multi-provider factory, agent registry, streaming responses, fallback templates, per-role rate limiting                                                                       | Designing AI features that work when AI is unavailable; prompt engineering for structured outputs; token estimation for cost control                              |
| **Testing Strategy**         | ~960 Jest test files and 123 Playwright specs, 3-layer pyramid (unit/integration/E2E), MSW for API mocking, RLS isolation proven by cross-role E2E                            | Writing meaningful E2E tests (user journeys, not UI snapshots); mocking Supabase at the right layer; integration test infrastructure design                       |
| **DevOps & CI/CD**           | Quality gates on every PR, a self-hosted runner for E2E and RLS suites, a database per branch (`dev` → `test` → `main`) migrated by CI before each deploy                     | Building CI that catches real issues; a $200 Actions bill taught cost discipline — scoped triggers, no broad schedules, self-hosted for the heavy suite           |
| **Real-Time Systems**        | SSE streaming for calendar/Spotify sync, Supabase Realtime for notifications, cancellable long-running operations                                                             | Managing streaming lifecycle (cleanup on disconnect, explicit cancel, error); module-level state for tracking active streams                                      |
| **Domain Modeling**          | Interval-based scale engine, chromatic pitch math with enharmonic spelling, chord voicing diagrams, chord parsing and Roman numeral analysis                                  | Encoding domain expertise as algorithms — the fretboard isn't a UI widget, it's a music theory engine with computed chromatic math                                |
| **Design Systems**           | Token system (spacing/color/dark-mode/interaction in one CSS layer), 25 domain component trees, 435-component dead-code purge                                                 | Consolidating three UI generations into one; proving components dead via import-graph analysis; how a token layer keeps restyling cheap                           |
| **Operational Engineering**  | 14 cron endpoints (reminders, digests, queue drain, webhook renewal, drive scanner, monitoring), health dashboard, streaming analytics                                        | Building systems that run unattended — dead letter queues, idempotent retries, distributed locking via `FOR UPDATE SKIP LOCKED`, cron registry with health checks |
