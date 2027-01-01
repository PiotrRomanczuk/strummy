# Strummy — Guitar Teacher CRM

**A student-management app for guitar teachers: repertoire, lessons, homework and practice in one place per student.** Built solo and used in my own teaching studio at [strummy.online](https://strummy.online).

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Live](https://img.shields.io/badge/Live-strummy.online-black?style=for-the-badge&logo=vercel)](https://strummy.online)
[![CI](https://github.com/PiotrRomanczuk/strummy/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/PiotrRomanczuk/strummy/actions/workflows/ci.yml)

<p align="center">
  <img src="./public/screenshots/dashboard.png" alt="Strummy teacher dashboard" width="100%" />
</p>

## Why it exists

As a guitar teacher with 20+ students, the most common question at the start of a lesson was _"What were we doing last time?"_ — and the answer lived in scattered notes, memory and guesswork. Strummy gives every student a single source of truth: their repertoire, lesson history, homework and progress, one click away.

It runs in production: real lessons are booked through it, notifications are sent, Spotify data enriches the song library and Google Calendar stays in sync.

## Try the demo

The **Try the demo** button on [strummy.online](https://strummy.online) signs you in as the demo teacher. You can also sign in directly:

| Role        | Email               | Password    |
| :---------- | :------------------ | :---------- |
| **Teacher** | `sarah@strummy.app` | `Demo2024!` |
| **Student** | `zosia@strummy.app` | `Demo2024!` |

These credentials are public on purpose. Writes are enabled: schedule a lesson, attach a song, log practice, and watch it appear on the student's side. The demo accounts reach only seeded demo data (`lib/demo/demo-accounts.constants.ts`).

---

## Project at a glance

_Counted from the `dev` branch on 2026-12-15._

| Metric                    | Value                                                                                                                         |
| :------------------------ | :---------------------------------------------------------------------------------------------------------------------------- |
| **Status**                | Live in production at [strummy.online](https://strummy.online), used in my own teaching studio                                |
| **Codebase**              | ~175,000 lines of TypeScript across ~1,750 source files (tests excluded)                                                      |
| **API surface**           | 132 route handlers + 72 server-action modules                                                                                 |
| **Database**              | July 2026 baseline: 62 tables, 199 RLS policies; 130 migrations since; 173 older migrations archived                          |
| **Testing**               | ~960 Jest test files (unit + integration) and 123 Playwright specs, 7,000+ test cases                                         |
| **CI/CD**                 | Quality gates on every PR; RLS and core-flow suites on a self-hosted runner; one database per branch, migrated before deploys |
| **External integrations** | Supabase, Spotify, Google Calendar, Google Drive, Gmail, OpenRouter, Ollama, Sentry                                           |
| **Background jobs**       | 14 jobs behind one daily Vercel Cron dispatcher                                                                               |
| **AI agents**             | 12 domain-specific LLM agents, each with a fallback template                                                                  |
| **History**               | 2,700+ commits and 900+ merged pull requests                                                                                  |

---

## Engineering highlights

The full write-up — problem, solution, the tricky part and key files for each — is in [docs/ENGINEERING_CHALLENGES.md](./docs/ENGINEERING_CHALLENGES.md).

| #   | Challenge                                  | In one line                                                                                                       |
| :-- | :----------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| 1   | Multi-provider AI with an agent registry   | Local-first Ollama with OpenRouter fallback, per-role rate limits, and templates so the UI works without AI       |
| 2   | Spotify integration with a circuit breaker | Backoff with jitter, `Retry-After`, token refresh, and AI-assisted fuzzy matching of typo-ridden titles           |
| 3   | Event-driven notification pipeline         | DB triggers → queue drained with `FOR UPDATE SKIP LOCKED` → email or in-app, with retries and a dead letter queue |
| 4   | Row-level security at scale                | Three roles isolated in Postgres, proven by a cross-role E2E suite                                                |
| 5   | Bidirectional Google Calendar sync         | Webhooks with renewal, SSE-streamed bulk import, cancellable streams, conflict resolution                         |
| 6   | Security hardening                         | Two audit sprints: IDOR, filter injection, forgeable sessions, CSP, a rate-limit race                             |
| 7   | Interactive fretboard                      | Scales and chords computed from interval formulas, with correct enharmonic spelling                               |
| 8   | Chord progression analyzer                 | Parser for messy teacher input, Roman numerals, archetype detection                                               |
| 9   | Student repertoire state machine           | Forward-only song status kept by a `SECURITY DEFINER` trigger                                                     |
| 10  | One design system instead of three         | Three UI generations consolidated; 435 dead components proven unreferenced and deleted                            |

---

## Technology stack

| Layer            | Technology                                         | Why this choice                                                                |
| :--------------- | :------------------------------------------------- | :----------------------------------------------------------------------------- |
| **Framework**    | Next.js 16, React 19                               | App Router for RSC/streaming; Server Actions reduce API boilerplate            |
| **Styling**      | Tailwind CSS 4 + token system, shadcn/ui           | One token file drives the whole look; mobile-first with dark mode              |
| **Database**     | PostgreSQL via self-hosted Supabase                | RLS as the security boundary; Realtime for live notifications                  |
| **Auth**         | Supabase Auth + Google OAuth                       | Three-role RBAC enforced in the database, not only in the app                  |
| **AI**           | OpenRouter (cloud) + Ollama (local)                | Cloud for reliability; local for privacy and development speed                 |
| **Integrations** | Spotify, Google Calendar, Google Drive, Gmail SMTP | Song metadata, scheduling sync, video library, email delivery                  |
| **Validation**   | Zod                                                | Runtime type safety at every API boundary; schemas shared by client and server |
| **Monitoring**   | Sentry, Vercel Analytics                           | Error tracking with source maps; Web Vitals and custom events                  |
| **Testing**      | Jest + Playwright                                  | Unit/integration with MSW mocks; E2E against real services                     |

---

## Architecture

```
                                      +------------------+
                                      |      Vercel      |
                                      |    (proxy.ts)    |
                                      |  Auth + CSP +    |
                                      |  RBAC gating     |
                                      +--------+---------+
                                               |
                    +--------------------------+---------------------------+
                    |                          |                           |
            +-------+-------+         +-------+---------+        +--------+--------+
            |  App Router   |         |   API Routes    |        | Server Actions  |
            |  (RSC + SSR)  |         | (132 handlers)  |        |  (72 modules)   |
            +-------+-------+         +-------+---------+        +--------+--------+
                    |                          |                           |
                    +--------------------------+---------------------------+
                                               |
                    +--------------------------+---------------------------+
                    |                          |                           |
            +-------+-------+         +-------+-------+          +--------+--------+
            |   Services    |         |   AI Layer    |          |   Integrations  |
            | (domain       |         | (Provider     |          | (Spotify,       |
            |  services)    |         |  Factory +    |          |  Calendar,      |
            |               |         |  12 Agents)   |          |  Drive, SMTP)   |
            +-------+-------+         +-------+-------+          +--------+--------+
                    |                          |                           |
                    +--------------------------+---------------------------+
                                               |
                              +----------------+----------------+
                              |         Supabase               |
                              |  PostgreSQL + RLS + Realtime   |
                              |  Triggers -> Notification Queue|
                              +---------------------------------+
                                               |
                              +----------------+----------------+
                              |    Background Processing       |
                              |  Daily dispatcher -> 14 jobs   |
                              |  Queue processor | Webhooks    |
                              |  Drive scanner | Digest emails |
                              +---------------------------------+
```

### Directory structure

```
strummy/
  app/
    (auth)/                 # Sign-in, sign-up, forgot-password, invitations
    actions/                # Server-action modules (AI, songs, lessons, users, email)
    api/                    # REST route handlers organized by domain
      ai/                   #   AI playground, debug, chat streaming
      calendar/             #   Google Calendar sync, webhooks, SSE streaming
      cron/                 #   Daily dispatcher + 14 background jobs
      spotify/              #   Search, sync, match approval with circuit breaker
      admin/                #   User management, drive videos, stats
    dashboard/              # Protected pages (teacher, student, admin views)
    onboarding/             # Teacher studio-setup wizard + student journey
    design-tokens.css       # Design tokens: spacing, color, dark mode, interactions
  components/               # One component tree per feature domain
  lib/
    ai/                     # Provider factory, agent registry, queue, streaming
    email/                  # Templates, retry handler, rate limiter, SMTP client
    music-theory/           # Chord parser, Roman numerals, scales, voicings, archetypes
    services/               # Domain services (notifications, calendar sync, matching)
    supabase/               # DB clients and helpers
  schemas/                  # Zod validation schemas
  supabase/
    baseline/               # Canonical schema from the July 2026 re-baseline
    migrations/             # Migrations since the re-baseline
    migrations_archive/     # Historical migrations (kept for the record)
  __tests__/                # Cross-cutting Jest tests (most tests sit beside their subject)
  tests/e2e/                # Playwright specs
  docs/app-blueprint/       # Agent-executable system map (domains, roadmap, ADRs)
```

---

## Screenshots

_Taken in July 2026, before the current design pass._

| Lessons                                                                      | Song detail                                                          |
| :--------------------------------------------------------------------------- | :------------------------------------------------------------------- |
| <img src="./public/screenshots/lessons.png" alt="Lessons" />                 | <img src="./public/screenshots/song-detail.png" alt="Song detail" /> |
| **Song library**                                                             | **Assignments**                                                      |
| <img src="./public/screenshots/songs.png" alt="Song library" />              | <img src="./public/screenshots/assignments.png" alt="Assignments" /> |
| **Student profile**                                                          | **Students**                                                         |
| <img src="./public/screenshots/student-profile.png" alt="Student profile" /> | <img src="./public/screenshots/students.png" alt="Students" />       |
| **Calendar**                                                                 | **Interactive fretboard**                                            |
| <img src="./public/screenshots/calendar.png" alt="Calendar" />               | <img src="./public/screenshots/fretboard.png" alt="Fretboard" />     |

---

## Running it locally

```bash
git clone https://github.com/PiotrRomanczuk/strummy.git
cd strummy && npm install

npm run setup:db       # start a local Supabase stack and reset it; the reset
                       # applies the migrations and supabase/seed.sql (needs Docker + Supabase CLI)

# Create .env.local with the URL and keys that `supabase status` prints:
#   NEXT_PUBLIC_SUPABASE_URL=...
#   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
#   SUPABASE_SERVICE_ROLE_KEY=...      # server-only: admin client and seed scripts
# Optional integrations (Spotify, Google, OpenRouter, Gmail) are configured
# the same way; see lib/supabase/config.ts and the integration's own module.

npm run seed           # optional: wipe the local stack and reload migrations + sample data
                       # (asks first; `npm run seed -- --yes` skips the question)
npm run dev            # http://localhost:3000
```

---

## Branches, CI and deployment

Three long-lived branches, each with its own database:

| Branch | Role                                                  | Deploys to                                      |
| :----- | :---------------------------------------------------- | :---------------------------------------------- |
| `dev`  | Integration; every feature PR targets it              | Not built on Vercel — checked locally and in CI |
| `test` | Verification on an anonymised copy of production data | Vercel preview                                  |
| `main` | Production                                            | [strummy.online](https://strummy.online)        |

- **Every PR** runs the quality gates in `ci.yml` (lint, typecheck, structure check, unit tests with coverage thresholds, integration tests, production build, secret scan), the RLS policy suite (`rls-hosted.yml`) and the core user flows in Playwright (`flows-hosted.yml`).
- **Full E2E matrix** runs on PRs labelled `e2e`, and nightly against the dev and test databases on a self-hosted runner.
- **Database migrations** (`deploy-db.yml`) reach each database when they land on its branch; a production build goes live only after its migrations are applied.
- **Merging into `main` is the release.** Only the owner merges into `main`, after checking `test`.

The map of all workflows and why each one exists: [.github/workflows/README.md](./.github/workflows/README.md).

---

## Documentation

The system is documented as an agent-executable **blueprint** in [`docs/app-blueprint/`](./docs/app-blueprint/) — an overview, domain docs with a fixed skeleton (data model, behavior, UI surfaces, gaps, test plan), a roadmap and ADRs.

| Guide                                                                 | Description                                           |
| :-------------------------------------------------------------------- | :---------------------------------------------------- |
| [ENGINEERING_CHALLENGES.md](./docs/ENGINEERING_CHALLENGES.md)         | The ten hard problems in detail, and what they taught |
| [00-overview.md](./docs/app-blueprint/00-overview.md)                 | Thesis, roles, core loop, schema truth, maturity map  |
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md)                             | System design, data flow, RLS security boundary       |
| [API_REFERENCE.md](./docs/app-blueprint/reference/API_REFERENCE.md)   | REST API and Server Actions reference                 |
| [DEVELOPMENT.md](./docs/app-blueprint/reference/DEVELOPMENT.md)       | Local setup and quality gates                         |
| [TESTING.md](./docs/app-blueprint/reference/TESTING.md)               | Testing mechanics and helpers                         |
| [91-testing-strategy.md](./docs/app-blueprint/91-testing-strategy.md) | Testing strategy and coverage philosophy              |
| [90-roadmap.md](./docs/app-blueprint/90-roadmap.md)                   | Ordered tranches of open work                         |
| [CONTRIBUTING.md](./CONTRIBUTING.md)                                  | How work flows through the repo                       |
