---
created: 2026-12-05
updated: 2026-12-05
---

# Showcase seed (`StrummyDevelopment` only)

A complete, fictional guitar studio around the dev role accounts, so every screen of the
teacher, the student and the parent shows real-looking data — the database you would show a
client. Polish names, real song titles from the existing library, ~4 months of history and a
month ahead. Report with screenshots: `docs/manual-tests/2026-12-05-showcase-seed.html`.

## Run

```bash
python3 scripts/database/seeding/dev/showcase/gen_showcase_seed.py \
  > scripts/database/seeding/dev/showcase/showcase-seed.sql
scp scripts/database/seeding/dev/showcase/showcase-seed.sql elite:/tmp/ && \
  ssh elite "docker exec -i supabase_db_StrummyDevelopment psql -U postgres -d postgres -q < /tmp/showcase-seed.sql"
```

Prints `showcase: 10 profiles, 158 lessons, 366 practice sessions`. Run the dev-studio seed
(`../gen-dev-studio-seed.py`) first if the song library is empty — the showcase reuses library
songs and aborts listing any that are missing.

## How it behaves

- **Idempotent.** Every row id starts with `5eed5c0e-`; a run first deletes everything with
  that prefix, then inserts again. Two runs give the same counts.
- **Always current.** Dates are SQL expressions against `now()` (Europe/Warsaw week), so a
  re-run moves the studio to today: lessons today, overdue assignments, streaks.
- **Guarded.** Aborts unless `teacher@dev.local` exists — the dev role accounts exist only on
  the dev stack. Never run it against `StrummyTest` or production.
- **Triggers off** (`SET LOCAL session_replication_role = replica`): no e-mails or queue rows for
  fictional people. The seed writes links, history, the credit ledger and repertoire totals itself.
- **Showcase profiles are `is_development = false`**: the RLS policy `hide_demo_profiles` hides
  development profiles from ordinary accounts, so the teacher would not see them otherwise.
  Their e-mails are `@showcase.dev.local`; they have no sign-in account.

## What it does not change

- The role accounts and the data tests rely on. `student@dev.local` plays "Emma" (lessons,
  repertoire, assignments are added, nothing is edited); `parent@dev.local` keeps one child
  (the billing E2E spec expects that); no feature access is granted to `student@dev.local`.
- Not removed by the cleanup: the teacher's `billing_settings` (inserted only when missing) and
  the previously active song of the week (deactivated, as the app does when picking a new one).

## Remove

Delete every table's rows whose `id::text LIKE '5eed5c0e-%'` in the order of `CLEANUP` in
`gen_showcase_seed.py` (that is exactly the first block of `showcase-seed.sql`).

## Files

`gen_showcase_seed.py` (entry, cleanup, order) · `cast.py` (students, songs) · `people.py` ·
`timeline.py` (lesson plan) · `notes.py` · `lessons.py` · `transcripts.py` · `practice.py` ·
`learning.py` (repertoire, practice, part tempo) · `skills.py` (skills, quiz, fretboard) ·
`assignments.py` · `billing.py` · `inbox.py` · `studio.py` · `media.py` · `sql.py` (helpers).
