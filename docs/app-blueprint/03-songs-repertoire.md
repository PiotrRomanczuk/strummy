---
created: 2026-07-18
updated: 2027-01-02
domain: Songs & Repertoire
tables:
  [
    songs,
    song_sections,
    song_analyses,
    song_analysis_sources,
    song_transcriptions,
    song_segments,
    student_repertoire,
    student_song_progress,
    song_status_history,
    song_requests,
    song_of_the_week,
    apple_shortcut_song_import_log,
    spotify_matches,
  ]
maturity: built
---

# Songs & Repertoire

## Purpose

The song catalog is the teacher-curated spine of the core loop: the teacher maintains a library of
songs (metadata, chords, media links), attaches them to lessons, and each attachment materializes
into the student's **repertoire** — the per-student, per-song record of what they are learning and
how far along they are. Around the catalog sit enrichment (Spotify matching), engagement features
(student song requests; song of the week, currently surface-less), and analytics
infrastructure (matviews — currently reader-less).

## Data model

All DDL: `supabase/baseline/cloud_schema_2026-06-22.sql`. Behavioral summaries only.

| Table                            | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                       | State                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `songs`                          | Catalog. Scalars (level/key/capo/tempo/time-signature/duration/year/category), `chords` text, `lyrics_with_chords`, media links (YouTube/UG/Spotify/TikTok/cover/gallery/`audio_files` jsonb), generated `search_vector` (title weight A, author B), soft delete via `deleted_at`, `is_draft`. Content-pipeline columns (`recording_queued_at`, `recorded_at`, `priority_bucket`) belong to doc 09.                                                        | **mounted**                           |
| `song_sections`                  | Structured per-section chords/lyrics/tab (`section_type` check: intro…outro, ordered). Full RLS exists; **no write path or UI anywhere** — the song edit form persists scalars only.                                                                                                                                                                                                                                                                       | **dormant**                           |
| `song_analyses`                  | Machine analysis of the recording (song2logic): tempo, metre, key, main chords, tuning and the full JSON; one row per song, staff-read, service-role-write. `scripts/backfill/2026-11-song-analyses.ts` copies a value into `songs` only where the column is empty and lists it in `filled_fields`. **No UI reads it yet.**                                                                                                                                |
| `song_analysis_sources`          | What each machine source said about the recording, kept whole: `chord-id` (Logic's Chord ID changes), `chord-compare` (song2logic `chord-review` of `songs.chords` against the recording, shape `schemas/SongChordReviewSchema.ts`), later `study`. One row per song and source; staff-read, service-role-write; loaded by `scripts/backfill/2026-11-song-analysis-sources.ts`, which never touches `songs`.                                               |
| `song_transcriptions`            | Machine transcription of the recording (song2logic `study`, SNG-12): every note of vocals, guitar, bass, piano, other and the drum parts (`tracks`, kept whole), the bar grid with real downbeats (`grid`) and per-track `stats`; one row per song, repertoire only, staff-read, service-role-write (`scripts/backfill/2026-11-song-transcriptions.ts`). Read by the staff-only transcription card on the song page.                                       |
| `song_segments`                  | The recording part by part (song2logic `segments`, SNG-16): per part its name, repeat, bars, chords with degrees and their loop, bass riff, drum groove and stem levels (`parts`), the bass of every bar apart (`bass_bars`), and the song's key, tempo, feel and metre; one row per song, repertoire only, staff-read, service-role-write (`scripts/backfill/2026-11-song-segments.ts`). Read by the staff-only song map card on the song page.           |
| `student_repertoire`             | **SSOT for per-student song progress.** Unique (student_id, song_id). `current_status` (`song_progress_status`), per-student overrides (preferred_key, capo, custom strumming), student+teacher notes, denormalized practice metrics (`total_practice_minutes`, `practice_session_count`, `last_practiced_at`), `difficulty_rating` (1–5), `self_rating` (1–5 confidence), `priority` (high/normal/low/archived), `is_active`, `started_at`/`mastered_at`. | mounted (student menu)                |
| `student_song_progress`          | **DEPRECATED** — superseded by `student_repertoire` (data migrated `20260222000000`, triggers dropped `20260322000001`). Uses the older `lesson_song_status` enum. Zero app readers (only generated types reference it). One live liability: the baseline's practice-undo trigger still targets it with a wrong column name — see 04-practice-progress PRA-1.                                                                                              | **dormant**                           |
| `song_status_history`            | Append-only audit of every status transition, written by two triggers (below). Read by `app/api/student/song-status-history/route.ts`.                                                                                                                                                                                                                                                                                                                     | supporting                            |
| `song_requests`                  | Student asks for a song: title/artist/notes/url, `status` pending/approved/rejected, reviewer + `song_id` (the song an approval put in the repertoire; kept after an undo). RLS: a student inserts and reads their own; a teacher reads and reviews the requests of their own students. Actions in `app/actions/song-requests.ts`, approval in the RPC `approve_song_request`.                                                                             | mounted (`/dashboard/songs/requests`) |
| `song_of_the_week`               | Single active teacher pick with `teacher_message` and active_from/until window. RLS: any authenticated reads; admin mutates. Actions in `app/actions/song-of-the-week.ts` (setting a SOTW also adds it to repertoires via `addSongToRepertoireAction`); **no UI imports them**.                                                                                                                                                                            | **built-unmounted** (actions only)    |
| `apple_shortcut_song_import_log` | Audit trail for the iOS-Shortcut Spotify→Strummy import (status success/duplicate/error, source shortcut/api/debug-page). The current endpoint `app/api/spotify/send-to-strummy/route.ts` inserts into `songs` but **no code writes this log table anymore**.                                                                                                                                                                                              | **dormant**                           |
| `spotify_matches`                | AI-scored candidate matches (track metadata, `confidence_score` 0–100, `ai_reasoning`, status pending/approved/rejected/auto_applied, reviewer fields). Written by `app/api/spotify/sync/*`; reviewed via `app/api/spotify/matches/*` routes; **no UI consumes the review routes**.                                                                                                                                                                        | **unbuilt UI** (API-only)             |

**Who changes a song** (2026-12-30): every teacher reads the whole library. A song and its sections,
techniques and card reviews are changed by the teacher who added it (`songs.created_by`; `songs.author`
is the artist) or an admin; a song without `created_by` is the admin's. The author cannot delete a song
that another teacher's lesson, homework or student uses (a student
they both teach does not count). Other teachers get "Make my own copy" on the song page.
Policies: `20261230160000_songs_author.sql` with `owns_content()`; in the app `lib/access/song-author.ts`.

**Matviews** (no app readers found — dormant analytics infra): `mv_song_engagement` (per-song
learner counts, mastery, avg practice minutes/difficulty, lesson appearances) and
`mv_song_popularity` (assignment counts, mastery rate). Refreshed by `refresh_song_engagement()`
(both, CONCURRENTLY); live prod also has post-baseline `refresh_song_matviews` (00-overview
§Schema truth).

**Enums**

- `song_progress_status` (repertoire): `to_learn → started → remembered → with_author → mastered`.
  Commented "linear, no backwards movement" — but see Two-path model below.
- `lesson_song_status` (lesson_songs + deprecated table): same five **plus `slow_tempo`**, a dead
  branch never mapped into `song_progress_status` (`CONTEXT.md`).
- `music_key`: 31 values (majors incl. enharmonics + minors). `difficulty_level`:
  beginner/intermediate/advanced.

## Behavior & rules

### The two-path Song Progress model (CONTEXT.md — do not add a third write path)

1. **Via-lesson cascade** — trigger `fn_sync_lesson_song_to_repertoire` (BEFORE INSERT and
   BEFORE UPDATE OF status on `lesson_songs`): resolves the lesson's student, auto-creates the
   `student_repertoire` row if missing, backfills `lesson_songs.repertoire_id`, and advances
   `current_status` **forward-only** (array-position comparison; sets `started_at` on first
   advance, `mastered_at` on reaching mastered). `slow_tempo` casts would fail —
   the enum value is unreachable from this path in practice.
2. **Direct teacher override** — `updateRepertoireEntryAction` (`app/actions/repertoire.ts`)
   writes any field including `current_status`; **regression is allowed** here (the correction
   path). For student callers the action whitelists `student_notes` + `difficulty_rating`
   (RLS `sr_update_own_notes` does not column-restrict, so the action is the guard). Self-rating
   has its own action (`app/actions/self-rating.ts`).

### History, notifications, deletion

- `song_status_history` is written by **both** paths: `track_song_status_changes` (INSERT/UPDATE
  on `lesson_songs`) and `fn_record_progress_history` (UPDATE OF current_status on
  `student_repertoire`). Append-only; never mutated by app code.
- `tr_notify_song_mastery` (AFTER UPDATE on `lesson_songs`): reaching `mastered` queues a
  `song_mastery_achievement` notification with running mastered-count (doc 07).
- **Soft delete**: `soft_delete_song_with_cascade(song_uuid, user_uuid)` refuses if
  `has_active_lesson_assignments` (song on a SCHEDULED/IN_PROGRESS lesson), else sets
  `deleted_at` and hard-deletes `lesson_songs` junction rows. Migration `20260715120000`
  extends the cascade to repertoire rows. `deleted_at IS NULL` filters everywhere.
- `find_similar_songs(title, threshold, max)`: trigram similarity, used for CSV-import dedupe
  (`app/actions/import-csv-songs.ts`).

### Access (RLS is the boundary — ADR-0001)

- `songs`: shared, teacher-curated catalog — `songs_select_active` lets any authenticated user
  (student, teacher, admin) read every non-deleted row; only admin/teacher can write. The
  restrictive per-lesson student policy this section used to describe (`songs_select_policy`) was
  dropped in the July 2026 rebuild (`20260718090200_songs.sql`, reaffirmed
  `20260727130000_legacy_policies_profile_space.sql`) — a student's _own_ songs live on
  `student_repertoire`, below, not on a filtered view of `songs`. The list read path uses an
  RLS-respecting client (`lib/services/songs-list-queries.ts` — the admin-client bypass flagged in
  spec 01 was fixed).
- `student_repertoire`: `sr_select_own` / `sr_select_admin_teacher`; student updates own
  notes/difficulty; staff update all. Parents: select via `is_child_of_parent` (parent UX unbuilt).
- `spotify_matches`: staff-only, all verbs. `song_requests`: a student their own, a teacher those of their own students.

### Spotify enrichment flow

`app/api/spotify/sync/route.ts` (+ `/stream`) walks non-deleted songs, searches Spotify, scores
candidates; confidence routing: **≥ 85** auto-applies onto `songs` (spotify_link_url, cover,
duration), **20–84** inserts a `pending` row in `spotify_matches` for review via the
`/api/spotify/matches/{approve,reject,action,count}` routes, **< 20** is skipped. OAuth + debug
surfaces live at `app/dashboard/admin/spotify-{connect,import}` (URL-only).

The client (`lib/spotify.ts`) is hardened: 30s per-request timeout, exponential backoff
1s→32s (up to 3 attempts on 5xx), 429 honors `Retry-After`, 401 invalidates the in-memory
token cache and retries once, and a circuit breaker opens after 5 consecutive failures
(auto-resets after 60s). Helpers: `resetCircuitBreaker()`, `clearTokenCache()`.

## UI surfaces

### List behaviour (the reference implementation of the list-table standard)

> Contract: [reference/LIST_TABLE_PATTERN.md](reference/LIST_TABLE_PATTERN.md).
> Changes to this list's filtering, sorting, pagination or row-click behaviour
> change the standard — update that document in the same PR.

The songs list is where `reference/LIST_TABLE_PATTERN.md` was derived from —
lessons and assignments follow it. All list state lives in the query string, so
any view is one shareable link, Back/Forward are the interaction history, and a
reload lands exactly where the user was.

| Param      | Meaning                                 | Omitted when |
| ---------- | --------------------------------------- | ------------ |
| `level`    | Difficulty chip                         | unset        |
| `key`      | Musical key                             | unset        |
| `author`   | Author contains                         | unset        |
| `category` | Genre/category tab                      | "All"        |
| `search`   | Title contains                          | empty        |
| `sort`     | Sort key **and** direction in one value | `newest`     |
| `page`     | 1-based                                 | page 1       |

Every list link — chips, tabs, sortable headers, pagination — is built by the single `buildHref` in
`components/songs/songs-list.helpers.ts`. Nothing concatenates a query string
itself.

**Filtering.** Selects apply immediately (`router.push`); text inputs debounce
~350 ms and use `router.replace`, so typing "blackbird" leaves one history entry
rather than nine. No Apply button — the list is the feedback. Level counts are
computed **ignoring the level filter** but respecting the others, so a user can
see how many songs sit behind each level _before_ switching to it; without that
every option except the active one reads `0`. The list and every count beside it
go through one `applySongFilters`, so a number is always the songs it opens.

**Category tabs** are derived from the data, not an enum — `category` is free
text. "All" leads with the total of all categories (the other filters still
apply; songs without a category count too), the rest sort by count, and
clicking the active tab clears it. Tabs toggle; they do not trap.

**Sorting.** Title, Author, Level, Key and Added are sortable column headers.
Each maps to an `[asc, desc]` pair: clicking an inactive column sorts ascending,
clicking the active one flips it, and the active column shows `↑`/`↓` in the
accent colour. "Learning" and "Mastery" are deliberately **not** sortable —
both are aggregates computed per page after the query, so a header link would
promise an ordering the server cannot deliver.

The pre-existing `newest`/`oldest`/`title` values still resolve. They predate the
sortable headers and are in bookmarks, so the `_asc`/`_desc` pairs were added
_alongside_ them; the Added column reuses `oldest`/`newest` as its own pair.

**Pagination.** Server-side, `SONGS_PAGE_SIZE = 50`, hidden at one page, ends
`aria-disabled` rather than removed so the control does not jump. No numbered
page links. A page past the end shows the last page. Rows that tie in the sort
are ordered by id, so every song is on exactly one page.

**Clicking a row** opens `/dashboard/songs/[id]`; Back returns to the same
filters and page. (A slide-in panel at `?selected=<id>` did this until
2026-12-16; old links redirect to the song page.)

Changing a filter resets to page 1 — page 7 of a new result set is usually empty
and reads as "no results".

**The row is not a `<Link>` wrapping its cells.** It is a grid of cells with one
_empty_ stretched link behind them, carrying only `aria-label={title}`; cells
ignore pointer events so the whole row navigates, and the student "want to
learn" cell re-enables them. A `<button>` inside an `<a>` is invalid HTML and
would navigate on every click, which is what rules the simpler markup out. The
consequence for anyone selecting rows: `a:has-text("Title")` matches nothing —
use the accessible name.

| Surface                                                                                                                             | Route                                                                                | State                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Songs list (filters, search, sort)                                                                                                  | `/dashboard/songs` → `components/songs/SongsList`                                    | **mounted** (teacher nav "Songs" under Teaching; student nav "Song Library" under Resources — shared catalog, no per-student RLS scoping)                                                                                                                                           |
| Song detail (hero, chords, usage/learners/related sidebar), harmony (staff + `song-harmony` students), chord sources (staff, SNG-8) | `/dashboard/songs/[id]` → `SongDetail`                                               | **mounted** — but left column includes static `ComingSoonCard` (see Open questions); extras hidden since 2026-12-29: usage, related, harmony, techniques, chord sources, transcription, song map, exercises, Production tab, song card button, suggested level (`SHOW_SONG_EXTRAS`) |
| Song create / edit (scalar fields)                                                                                                  | `/dashboard/songs/new`, `/dashboard/songs/[id]/edit`                                 | **mounted**, staff-gated                                                                                                                                                                                                                                                            |
| Student repertoire (read + own notes/difficulty/self-rating edit)                                                                   | `/dashboard/repertoire` → `components/repertoire/`                                   | **mounted** (student nav "My Repertoire" under Learning, revealed 2026-07-19)                                                                                                                                                                                                       |
| Teacher per-student repertoire management                                                                                           | student profile surface (add/remove/status override)                                 | **mounted** via student detail                                                                                                                                                                                                                                                      |
| Songs analytics / chord analysis                                                                                                    | `/dashboard/songs/analytics` (stub "Coming soon"), `/dashboard/songs/chord-analysis` | stub / URL-only (admin stats: doc 10)                                                                                                                                                                                                                                               |
| Spotify admin (connect, import debug)                                                                                               | `/dashboard/admin/spotify-*`                                                         | URL-only                                                                                                                                                                                                                                                                            |
| Song requests                                                                                                                       | `/dashboard/songs/requests`; the student's form on the songs list                    | **mounted**                                                                                                                                                                                                                                                                         |
| Song of the Week                                                                                                                    | —                                                                                    | **unbuilt** (actions exist, nothing mounts them)                                                                                                                                                                                                                                    |

### An exercise on the song page

A row with the category `Ćwiczenia` and a tab (`songs.tab_notation`) opens on its tablature, with `songs.notes` above it
as the hint on how to practise. The chords are one tab away; a Lyrics tab shows only when it has words. A link with
`?tab=` still opens the tab it names, and an exercise without a tab looks like any song.

### Missing-links queue (`/dashboard/songs/links`, staff)

Every live song with no `youtube_url`, each with a YouTube search link and a field for the video's link
(`app/actions/song-links.ts`, `components/songs/links/`). "Exercise" / "Other" set `category` to `Ćwiczenia` /
`Inne` (`NO_RECORDING_CATEGORIES` in `schemas/SongLinkSchema.ts`) for entries with no recording; those leave the
queue and appear as category tabs on the list. No tool takes these two for a wrong genre or looks for a recording
(data quality, AI genre proposals, Spotify sync, YouTube suggestions), and an exercise is not asked for what only a song
has: a key, chords, a tempo, a strumming pattern, a tab link. Entry point: "Missing links" in the songs list header.

## Gaps & planned work

Scope frame (grill 2026-07-18): **no v1 gaps in this domain**; the trust pass's only v1 gap
across docs 03–05 was PRA-1 (doc 04), shipped 2026-07-19. Everything below is **v1.1**.

_Shipped 2026-07-19: SNG-5 (`student_song_progress` dropped)._
_Shipped 2026-11-13: SNG-7 — `song_analysis_sources` + loader of song2logic `chord-review` runs (chord review
and Chord ID per song)._
_Shipped 2026-11-13: SNG-8 — data-quality rule `song.chords-verified` (fails on `conflict` only; a difference
only song2logic `analyze` saw is `check`), staff-only "Chord sources" card on the song page, and the loader
filling EMPTY `chords` (Chord ID), `capo_fret` (Chord ID agreeing with the sheet) and `key` (two sources agree,
no capo), listed in `song_analyses.filled_fields`. Most songs are still reviewed by `analyze` alone until
song2logic runs Chord ID on them (~320 songs)._

### SNG-1 · Song requests surface (v1.1)

Built: the student's "request a song" form and the teacher's review queue (journey B3.4) at
`/dashboard/songs/requests`. A new request sends the in-app notice `song_request_submitted` to the
student's active teachers (`lib/services/song-request-notify.ts`; each can switch it off).

Approving calls `approve_song_request` with the teacher's own rights. In one transaction it saves the
decision, finds the song and adds it to the student's repertoire (`to_learn`; a hidden entry is shown
again and keeps its stage). The song is the one the request already points at, else a published or own
song with the same title and artist, else (a request without an artist) the one published song with that
title, else a new draft owned by the teacher, with the link the student gave. Approving twice, or again after an undo, gives one song. Undo returns the request to pending and
leaves the song and the repertoire entry in place.

### SNG-2 · Song of the Week resurfacing (v1.1)

Concept: teacher picks one song/week with a message; students see it on their dashboard. Actions
(`app/actions/song-of-the-week.ts`) already deactivate the previous pick and push the song into
active students' repertoires; the dashboard card that consumed them died in the July 2026
dead-component purge. Gap is a single dashboard card + a teacher picker. Open question: SOTW vs
assignments overlap — is this a lightweight broadcast assignment, and should it write one?

### SNG-3 · Spotify match review UI (v1.1)

Concept: admin queue over `spotify_matches` (pending rows, confidence + AI reasoning,
approve/reject). API routes are complete (`app/api/spotify/matches/*`); gap is a page consuming
them. Until built, the sync's auto-apply path is the only effective outcome; pending rows just
accumulate. Open question: is manual review worth a surface at 1-teacher scale, or should the
auto-apply threshold simply be lowered and this table retired?

### SNG-4 · Song sections write path (v1.1)

Concept: structured sections (chords/lyrics/tab per verse/chorus…) replacing the freeform
`chords` + `lyrics_with_chords` columns; today advertised only by the static `ComingSoonCard`.
Schema is ready (`song_sections` + RLS). Open design questions: authoring UX (form vs
markdown-ish DSL), migration of existing freeform data, whether the student view needs sections
at all before real demand exists.

### SNG-12 · Song transcriptions + staff transcription card (v1.1)

Concept: song2logic `study` transcribes the stems of a song's recording; `song2logic strummy-notes` turns a Strummy
export into a batch the loader writes to `song_transcriptions` (repertoire songs only — owner decision 2026-11-15,
an exception to "song2logic data stays on the Mac"). The song page shows staff a piano roll of the bass line and the
vocal melody, eight bars at a time, drawn from seconds through the recording's real downbeats (bars drift from a
steady tempo in about half the songs). Students never see it (RLS + page gate). Known limits: notes that end before
bar 1 (pickups) are not drawn; a song linked to a different video than the transcribed one is not loaded.

### SNG-13 · Repertoire statistics for the admin (v1.1)

Concept: `/dashboard/admin/repertoire-stats` over every song with its analysis, transcription stats and student
count, seven views in the URL (design: Claude Design project "Strummy", file "Statystyki repertuaru", 2026-11-16):

- **Overview**: coverage as steps on one 0–total axis (analyses can outnumber links: song2logic finds recordings
  elsewhere), and the songs missing each step, the ones most students play first.
- **Data quality** (moved here from `/dashboard/admin/data-quality`, which now redirects): the song quality score
  and fix queue of `lib/data-quality/`, plus four consistency rules from the recording (`song.{key,tempo,chords,
duration}-recording`: an unexplained disagreement fails; a placeholder key or impossible tempo counts as missing,
  not as disagreeing). The song page's quality card scores the same rules.
- **Strummy vs recording**: errors to fix apart from explained disagreements — a guitar tuned down (the chords agree
  after a shift, -1 = half a step), a capo, the relative key, half/double tempo, an unsure key detection. The
  suggested capo is a playing hint, never a disagreement.
- **Songs**: the table with Strummy beside the recording, filtered and paged on the server; up to three side by side.
- **Song vs repertoire**: numbers as a percentile (extremes named, never 0%/100%), keys only as "same key as N
  songs"; under 30 songs every song is a point and the standing is a count.
- **Progressions**: the recordings' progressions in degrees, known patterns, and one song's progressions against
  Strummy's chord sheet (or only its chord list: order uncertain), with the recording's sections.
- **Arrangement**: every transcribed track of up to three songs against the transcribed repertoire.

Note names switch between B/Bb and H/B (`?names=pl`); every list exports as CSV (`/api/admin/repertoire-stats/csv`,
admin only). Depends on SNG-12.

### SNG-14 · Fill empty song fields from the recording (v1.1)

Concept: where Strummy has no tempo, key or chords and song2logic measured them, the data-quality view proposes
the value with a confirm-then-save button (`app/actions/song-fill.ts`, admin only). The value is computed again on
the server, only an empty field is written (a placeholder "C" and an impossible tempo count as empty), measured
keys are respelled to Strummy's sharps (Eb → D#), an unsure key (strength < 0.6) is not proposed, and a song with a
capo gets no key or chords (the recording sounds the capo, Strummy stores shapes). On the local copy: 164 values in
73 songs (67 tempos, 51 keys, 46 chord lists).

### SNG-15 · AI proposals for genre, level and artist (v1.1)

Concept: a model proposes what a song's own data cannot give — a genre from `CANONICAL_GENRES`, a difficulty level,
a missing artist — and an admin accepts or rejects each proposal in the data-quality view (one by one, or every
proposal at 80% confidence or more). Proposals live in `song_suggestions` (admin-only RLS; one open proposal per
song and field); nothing reaches `songs` until accepted, and a field filled meanwhile turns the proposal `stale`.
**The app never calls a model** (owner decision 2026-11-16: leave Vercel out for now): proposals come from
`scripts/backfill/2026-11-song-suggestions.ts` on a home machine, with Claude Code headless (`claude -p`, no tools /
MCP / settings, ~600 tokens a call) or the local Ollama model. The model sees titles, artists and chords — nothing
about students. On the local copy: 282 proposals (235 genres, 40 levels, 7 artists), 128 at 80% or more.

### SNG-11 · Lab — the owner's private data hub, local and admin-only (2026-11-13)

Concept: one place to look through everything collected around the repertoire that must never be
published — Guitar Pro tabs from a torrent, Ultimate Guitar sheets via Chordonomicon (CC BY-NC),
Spotify likes, song2logic scan / Chord ID / study / `analyze` results — beside public reference
datasets (Billboard Hot 100, McGill Billboard, Groove MIDI), joined per song. The hub is built
outside this repo by song2logic's `research/hub/build_hub.py`; Strummy only reads it.

Boundary: the Lab exists only when `PRIVATE_DATA_DIR` (server-side, `.env.local` on the owner's
Mac) points at the hub's folder (`lib/private-data/config.ts`). Without it — every deployed
environment — the pages 404 and the sidebar has no entry; with it, only the admin gets past
`requireLabAdmin`. No data, paths or excerpts are committed (this repo is public); tests build
synthetic hubs in a temp folder. Reads are restricted to files the manifest lists.

Slices: (1) source browser — `/dashboard/admin/lab` (sources, counts, licences) and
`/dashboard/admin/lab/sources/[source]` (search + paging over raw rows, full row as JSON);
(2) one page per song with every source's rows side by side, plus an admin card on the song page;
(3) the tab library with an alphaTab player (`@coderline/alphatab`). Open question: which of
these facts, if any, ever become product features (difficulty hints, form, tuning) — decided
after the owner has looked around.

### SNG-16 · Song segments + staff song map card (v1.1)

_Hidden with the other song extras since 2026-12-29 (`SHOW_SONG_EXTRAS`)._

Concept: song2logic `segments` describes a recording part by part; `song2logic strummy-segments` turns a Strummy
export into a batch the loader writes to `song_segments` (repertoire songs only, as SNG-12). The song page shows
staff a "song map": the form as a strip (a part's width is its bar count, its stripe its kind), and for the picked
part the chords bar by bar with their degrees (the loop and its repeat count when the part loops), the drums as a
sixteenth grid with the groove in words (kick on 1 and 3, snare on 2 and 4, hi-hat in eighths) and the bass riff —
with note names only when an average bar plays at least 60% of it, else the rhythm alone. Students never see it
(RLS + page gate). Not `song_sections` (the teacher's own sections, still without a write path): the two are not
merged. Known limits: part names exist only for songs analysed with allin1 (others show letters); the analysis
reads 6/8 as six beats; a song linked to a different video than the analysed one is not loaded. The repertoire
statistics do not read this table yet (progressions per part, a rhythm view and similar songs are the next step).

### SNG-17 · Interactive song card (v1.1)

Concept: one page per song to play along with — `/dashboard/songs/[id]/card` — drawn only from the analysis of the
song's recording (`song_analyses` + `song_segments`; never from Guitar Pro tabs). One clock in seconds of that
recording drives every section: the parts over a timeline, the current and next chord with their shapes, the current
part's bars as a chord chart, and a sixteenth grid of the bar (chord and strum; for the teacher also the bass and
the drums, marked approximate). Parts are used only when heard in the same recording as the analysis. The clock is
the embedded YouTube video (the only sound; a video whose owner forbids embedding, player error 101/150, shows
"recording unavailable"); its speeds are the player's own (usually 50/75/100%), and a synthesised backing track
(chords in the card's strum + metronome) plays at any tempo from 40%. Chords from the analysis are a proposal
(~60–65% major/minor agreement on the reference songs): the teacher approves them per group of parts (one kind
built on one loop, e.g. all choruses), corrects a bar, and corrects the strum per part — the analysis hears where
the hand hits, not its direction, so the default is down on the eighths, up between. The capo the analysis
suggests stays a hint for the teacher. Students get the card without bass, drums, degrees and approval; chords not
yet approved are greyed with a note. A link can open the card on a part with its loop and tempo (homework).
Design: Claude Design project "song2logic — Karta utworu", page "Karta utworu w Strummy" (2026-11-23).

### SNG-18 · Teacher's recordings (v1.1)

Concept: the teacher's own videos of a song as links — the files live on YouTube and TikTok (owner decision
2026-12-28), Strummy stores the address and the kind: whole song, slow, hard part, short (`song_recordings`). The song
page plays the YouTube ones in one player (youtube-nocookie, already the only site in `frame-src`) and links to TikTok.
`songs.youtube_url` stays the ORIGINAL recording, which the song card plays along with — never the teacher's video.
Staff read all and add; the author or an admin removes; no edit (remove and add). A student reads the recordings of the
songs given to them only, because the full videos are unlisted: in their repertoire, in a lesson, or in homework that was
not deleted or cancelled, as its song or as an exercise linked to a step; a demo account reads none. Known limits: Strummy does not check
that the video exists or may be embedded — the row's link to the site is the way out; parents see nothing.

### SNG-19 · The owner's recording path (v1.1)

Concept: the owner walks a student's whole path himself and passes a step by recording a training video of it (owner
decision 2027-01-02). `/dashboard/admin/recording-path` shows the beginner level in order, 10 stages and 18 steps, each
an exercise or a song: what is recorded, and the next thing to record. The order is code
(`lib/songs/recording-path/beginner-path.ts`, stages after `skills.lesson_group`, doc 11). Progress is never stored: it
is read from the owner's own rows of `song_recordings` (SNG-18), where whole song and slow pass a step, hard part and
short are only listed. A song is found by title and author, an exercise by `songs.exercise_key`; a step that has no row
yet says what it waits for and counts as not done. Admin only, never shown to a student. Design:
`docs/analysis/2027-01-02-recording-path-design.md`. Left: the CNT-7 card (doc 09) suggesting the next step, the
intermediate level.

### SNG-20 · Our own exercises (v1.1)

Concept: an exercise is a row of `songs` with the category `Ćwiczenia`. The ones we write live in code
(`lib/exercises`) under a stable key (`songs.exercise_key`), so every database gets the same text and a correction is a
pull request. `scripts/backfill/2027-01-repo-exercises.ts` puts them into a database and may run again at any time: it
adds what is missing, leaves an exercise deleted in the app deleted, and only lists one whose text was edited there
(`--overwrite` takes it back to the repo's text). By default it loads what the recording path (SNG-19) asks for, because
a loaded exercise is in every student's library at once; `--all` loads the rest. It refuses production unless told
`--production`; the owner runs it there, after the release that brings the exercises.

Two kinds. A pattern (scale, spider, arpeggio) is a list of notes and its tab is generated (`patterns-*.ts`). An exercise
that teaches something in steps is written by hand, tab included, one file each in `lib/exercises/written/`: two to four
steps, each one thing harder than the last, each a system of at most 34 characters (what a homework step shows on a small
phone without scrolling), chord names and counts under the strings. The hint has up to five lines: what to watch in each
step, and last "Gotowe, gdy …". In homework a student sees the tab alone, so its headings have to make sense without the
hint. `written-exercises.test.ts` holds the format, compares every strum with the shape of the chord named under it, and
the strings and fingers a hint names with the app's chord diagrams. Keep digits out of a new key: the secret scan in CI
can take a mix of letters and digits for an API key, and it reads every commit of every pushed branch. What no test can
say is whether an exercise teaches well: the owner plays each one before it goes to students.

## Test plan

Journey catalog: `reference/E2E_JOURNEYS.md` §A3 (teacher songs), §B3 (student songs read-only),
§B7 (repertoire).

- **E2E (exist)**: `tests/e2e/teacher/` songs CRUD (A3.1); `tests/e2e/student/songs-read.spec.ts`
  (B3.1–B3.3: no create/edit controls, search + resource links);
  `tests/e2e/student/repertoire.spec.ts` (B7.1 view own, B7.2 self-rating edit, B7.3 no
  add/remove controls); `lib/testing/rls/__tests__/core-tables.rls.test.ts` (students can't read
  each other's repertoire).
- **E2E (missing, tied to gaps)**: B3.4 song request (SNG-1), A3.3 Spotify import (SNG-3),
  A6.4/A6.5 teacher repertoire management journeys.
- **Unit/integration**: chord parser + `upperCaseChordRoots` normalization; import-csv dedupe via
  `find_similar_songs`; RLS suites for `songs` / `student_repertoire` policies; status-cascade
  integration (lesson_songs insert → repertoire row + history row; forward-only guard; teacher
  override regression writes history).

## Open questions

- **Search bypasses `search_vector`**: `lib/services/songs-list-queries.ts` filters with
  ILIKE; the generated tsvector column has no reader. Switch to
  `textSearch('search_vector', …)` or accept ILIKE at this catalog size.
- **ComingSoonCard honesty**: the student-visible song detail advertises Tablature / Sections /
  "Assign as homework" as coming. The trust pass forbids placeholder features on student surfaces
  — remove the card, or reword to teacher-only? (Cheap; decide at cutover review.)
- `songs.priority_bucket` check constraint hardcodes `'may'`/`'june'` buckets — content-pipeline
  smell (doc 09); rename to neutral values when that domain is touched.
- `slow_tempo` in `lesson_song_status` is unreachable and unmapped — retire with SNG-5 or keep as
  historical data value?
- Matviews have no readers: wire them into admin stats (doc 10) or drop them from the baseline?

## References

- DDL: `supabase/baseline/cloud_schema_2026-06-22.sql` (tables above; functions
  `fn_sync_lesson_song_to_repertoire`, `fn_record_progress_history`, `track_song_status_changes`,
  `soft_delete_song_with_cascade`, `find_similar_songs`, `refresh_song_engagement`)
- Actions: `app/actions/{songs,song-edit,song-form,repertoire,self-rating,song-requests,song-of-the-week,import-csv-songs}.ts`
- API: `app/api/song/`, `app/api/spotify/`, `app/api/student/song-status-history/`
- UI: `components/songs/`, `components/repertoire/`
- Catalog seed: [reference/TIKTOK_CHANNEL_DATA.md](reference/TIKTOK_CHANNEL_DATA.md) — 23 distinct
  covers from the owner's TikTok become `songs` rows with `tiktok` links (via doc-09 CNT-4)
- Superseded: `docs/specs/01-songs.md` (deleted 2026-07-18; git history), `docs/specs/05-repertoire-practice.md` (deleted 2026-07-18; git history) (repertoire half)
- Domain language: `CONTEXT.md` (Song Progress two-path model) · RLS: `docs/app-blueprint/reference/ARCHITECTURE.md`
