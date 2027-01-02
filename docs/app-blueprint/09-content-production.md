---
created: 2026-07-18
updated: 2027-01-02
domain: Content Production & Media
tables: [content_posts, content_post_metrics, hashtag_sets, song_videos, drive_files]
maturity: mixed
---

# Content Production & Media

## Purpose

The owner's video/social pipeline plus the app's Google-Drive media layer. Two distinct halves:

1. **Social pipeline** (`song_videos` production state + `content_posts` per-platform slots +
   `hashtag_sets` + `content_post_metrics`) — plan, publish, and track short-form guitar videos
   on TikTok / Instagram / YouTube Shorts.
2. **Drive media** (`drive_files`, and `song_videos` storage columns) — Google Drive files
   attached to songs, lessons, assignments, and profiles, streamed through the app.

**Strategic status (grill decision 2026-07-18): the social pipeline is PARKED.** It is marketing
tooling, not student trust, so it is excluded from the v1/v1.1 trust pass. Its gaps below carry
briefs but are explicitly "parked — backlog, not v1/v1.1". Drive media, by contrast, serves the
core loop (song/lesson attachments) and stays live.

## Data model

| Table                  | Role                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `song_videos`          | A recording of a song stored on Drive: Drive file ids, duration/thumbnail, quality checklist (`is_recording_correct`, `is_well_lit`, `mic_type`, `is_audio_mixed`, `is_video_edited`), `production_status` (`idea → recording → edited → ready`), per-platform `published_to_*` flags + media ids, song `match_confidence`/`match_source`                          |
| `content_posts`        | Per-platform distribution slot for a video: `platform` (`tiktok/instagram/youtube_shorts`), `status` (`planned/scheduled/published/archived/failed`), schedule/publish times, hook/caption, `hashtag_set_ids[]` + extras, external ids, cached engagement counters                                                                                                 |
| `content_post_metrics` | Time-series snapshots of a post's engagement (views/likes/comments/shares/saves)                                                                                                                                                                                                                                                                                   |
| `hashtag_sets`         | Reusable named hashtag bundles referenced by posts                                                                                                                                                                                                                                                                                                                 |
| `drive_files`          | Polymorphic Drive attachments — see visibility model below                                                                                                                                                                                                                                                                                                         |
| `lesson_transcripts`   | One speaker-labelled text transcript per lesson (`lesson_id` unique): `source` (`wispr/paste/upload`), `external_id` (recorder's id, unique — re-pushing updates), `recorded_at`/`ended_at`, `summary` (≤ 20k), `body` (≤ 100k), `language`, `share_link`, `created_by`. RLS = `can_manage_lesson`: the lesson's teacher or admin; the student role never reads it |

**`sync_song_video_published_flag()`** (trigger on `content_posts` insert/delete/status change):
recomputes the parent `song_videos.published_to_{tiktok,instagram,youtube_shorts}` flags from the
set of `published` posts, so the video row is always an accurate rollup of its distribution slots.

**`drive_files` polymorphic attachment + visibility model**: one row per Drive file, attached via
`entity_type` (`song/lesson/assignment/profile`) + `entity_id`; `file_type` in
`audio/pdf/video/document/image`; soft-delete via `deleted_at`; ordered by `display_order`.
Staff read a file when they uploaded it, are an admin, or may attach there: any teacher for a
song, the teacher of that lesson for a lesson (also after the collaboration ended), the student's
present teacher for an assignment or a profile (OpenProject #4282).
For students, visibility is a three-level enum: **`private`** (staff only), **`students`** (visible
to students linked to the entity), **`public`** (any authenticated user). Enforced by RLS plus
the `/api/drive/files*` handlers; binary content streams through
`/api/drive/files/[fileId]/stream` so Drive credentials never reach the client.

## Behavior & rules

- **Production checklist** — `song_videos.production_status` advances `idea → recording → edited
→ ready`; the boolean quality flags are the recording checklist
  (`RecordingQualityForm`).
- **Distribution** — a `ready` video gets one `content_posts` row per target platform; publishing
  is manual (external ids/URLs pasted back), no platform API integration.
- **Metrics** — entered manually via `PostMetricsForm`; each save appends a
  `content_post_metrics` snapshot and updates the cached counters on the post.
- **Drive scan** — `app/api/cron/drive-video-scan` (daily 03:00) walks the Drive folder via
  `lib/services/drive-video-sync.ts`, creates `song_videos` rows for new files, auto-matches
  them to songs (`match_source` `auto/manual/spotify`, `match_confidence` 0–100), and notifies
  admins.
- **API** — `/api/content/{posts,posts/[id],posts/[id]/metrics,hashtag-sets,calendar}` (RLS-scoped,
  teacher/admin only; ADR-0001 — handlers don't re-filter ownership);
  `/api/song/[id]/videos*` for per-song recordings; `/api/admin/drive-videos*` for the admin
  video pool; `/api/drive/files*` for generic attachments. The imports from the owner's own
  accounts are admin only (OpenProject #4281): `/api/admin/drive-sync`,
  `/api/admin/drive-videos/create-from-spotify` and `/api/spotify/send-to-strummy` (the Shortcut).

## UI surfaces

| Surface                 | Route / component                                                                                            | Status                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Production tab          | `components/songs/production/ProductionTab.tsx` inside `SongDetailTabs`                                      | **built-unmounted** — tab gated behind `{false &&}` |
| Post/metrics forms      | `PostList`, `PostFormDialog`, `PostMetricsForm`, `HashtagSetPicker`, `RecordingList`, `RecordingQualityForm` | built (children of ProductionTab)                   |
| Admin drive videos      | `/dashboard/admin/drive-videos`                                                                              | placeholder page → **unbuilt** UI                   |
| Song/lesson attachments | Drive file lists inside song & lesson detail (docs 02, 03)                                                   | **mounted** (via their domain editors)              |

**Blocker verification (2026-07-18)**: `SongDetailTabs.tsx` still hides the Production tab with a
comment "content_posts tables not yet live in prod (pending migration
`20260427120000_content_production.sql`)". That blocker is **stale**: `content_posts`,
`content_post_metrics`, and `hashtag_sets` are all present in the verified baseline
(`cloud_schema_2026-06-22.sql`) and therefore in StrummyProd. Nothing schema-side prevents
re-enabling the tab — it stays off only because the pipeline is parked. (Today's live stack,
StudentManager, predates the cutover; re-enable after cutover, not before.)

The old superseded-spec cleanup items (delete `AppSidebar` content nav entry, prune
`/dashboard/content/*` placeholders) are done — those routes and the nav entry no longer exist.

## Gaps & planned work

CNT-2…4 are **parked — backlog, not v1/v1.1** (grill decision 2026-07-18). CNT-5…8 were added
2026-10-13 as an **active** owner-motivation thread (recording backlog fed by lesson transcripts)
and are ordered in [90-roadmap.md](90-roadmap.md) Tranche 6.

_Shipped 2026-07-19: CNT-1 (Production tab re-enabled)._

### CNT-2 — admin drive-videos page (parked)

`/dashboard/admin/drive-videos` is a "Coming soon" placeholder while `/api/admin/drive-videos`
works. Build a review UI for the scanned pool (confirm/deny auto-matches using
`match_confidence`). Parked — operator tooling.

### CNT-3 — automated metrics ingestion (parked)

`content_post_metrics` is manual entry only. Platform-API ingestion is explicitly out of scope
until the pipeline itself is unparked.

### CNT-4 — backfill the owner's real TikTok channel as seed data (parked)

The owner's live channel `@justmeandguitars` is this pipeline running by hand: 24 song covers +
5 engagement posts, captured 2026-07-19 with view counts, captions, and hashtags in
[reference/TIKTOK_CHANNEL_DATA.md](reference/TIKTOK_CHANNEL_DATA.md) (schema mapping + a
machine-readable seed block). Write a dev loader (`scripts/database/seeding/dev/`) that inserts,
per cover: a `songs` row (populating the `tiktok` link + doc-03 catalog seed), a `song_videos` row
(`production_status='ready'`, `match_source='manual'`, `match_confidence=100`), a `published`
`content_posts` row (let `sync_song_video_published_flag()` set the `published_to_tiktok` flag),
and one `content_post_metrics` snapshot; plus one `hashtag_sets` row (`acoustic-cover-base`).
**Value**: un-hollows the Production tab demo (CNT-1) and gives `content_post_metrics` a real
baseline instead of a cold start. Acceptance: loader is idempotent (keyed on title+artist), a
seeded StrummyProd-shaped DB renders the Production tab with real rows, and
`sync_song_video_published_flag` produces correct rollups. Parked with the rest of the domain —
do after cutover, alongside CNT-1.

_Shipped 2026-10-14: CNT-5 (`lesson_transcripts` + `POST /api/transcripts/ingest` + read-only
"Transkrypcja" card on the lesson page). Paste/upload UI not built — the recorder pushes via API._

### CNT-6 — "sztos, trzeba to nagrać": song mentions mined from the transcript (active)

**Missing**: the moment in a lesson when the teacher says a song is great and should be recorded
evaporates. `songs.recording_queued_at` / `recorded_at` already exist (toggle in
`app/actions/songs.ts:340`), so the queue has a home — nothing feeds it.

**Approach**: (2026-10-19: the CNT-8 draft already extracts and catalog-matches every song;
extend its song items with `sentiment` + `quote` instead of a second agent and a second call.)
Originally: a `transcript-song-miner` agent (doc 08 registry) that takes a transcript and
returns `{ title, artist?, confidence, sentiment: 'enthusiastic'|'neutral', quotes[] }` per
mention, matched against the catalog (`songs.search_vector`, fuzzy on title) and flagged
`new` when absent. Teacher reviews a checklist on the lesson page: per row **"Dodaj do lekcji"**
(→ `lesson_songs`), **"Do nagrania"** (→ `recording_queued_at = now()`, creating a draft `songs`
row when `new`), **"Pomiń"**. Nothing is written without the click (same contract as every
AI surface in doc 08). Enthusiasm cue words in Polish (`sztos`, `zajebist*`, `mega`, `trzeba to
nagrać`, `fajne`) are prompt examples, not a regex gate.
**Files**: `lib/ai/agents/transcript-song-miner.ts` · `app/actions/transcript-mining.ts` ·
`components/lessons/LessonTranscript.Mentions.tsx`. **Accept**: on the owner's real 2026-10-13
lesson transcript (kept out of the repo — it names people) the miner returns Queen — _Hammer to Fall_ and _Now I'm Here_ (both enthusiastic)
and does not invent a third; accepting the second row queues it for recording and links it to the
lesson in one click.

### CNT-7 — "Do nagrania" board + motivator card (active)

**Missing**: the queue is invisible except as a per-song toggle. The owner wants the app to
**nag him to record**, not to manage socials.

The order in which he records his own training videos is SNG-19 (doc 03). This board holds songs that came up in
lessons; when it is empty, its card can suggest the next step of that path.

**Approach**: `/dashboard/songs/recording-queue` (teacher): table of queued songs — title,
artist, queued since, which lesson/student it came from (via `lesson_songs` + CNT-6
provenance), the quote that made it a "sztos", level; sort oldest-first; actions "Nagrane" (sets
`recorded_at`, optionally creates a `song_videos` row — the existing pipeline) and "Zdejmij".
Teacher home gets a **"Do nagrania"** card: queued count, recorded this month vs last, the
oldest item with its age in days, one button to the board. Streak = consecutive weeks with ≥1
`recorded_at`. No social metrics on this card (CNT-3 stays parked).
**Files**: `app/dashboard/songs/recording-queue/page.tsx` ·
`components/songs/recording-queue/RecordingQueue.tsx` (+ `.Row.tsx`) ·
`components/dashboard/teacher/…RecordingCard.tsx` · nav under "Utwory". **Accept**: a song
queued from CNT-6 appears on the board with its lesson and quote; marking it recorded moves the
month counter; the card shows "najstarsze: 23 dni" for a 23-day-old item.

### CNT-8 — recording → lesson draft: songs, notes, homework, skills (active)

**Missing**: after a recorded lesson the teacher still re-types everything by hand — songs and
how far each got, notes, homework, techniques practised. `lesson-notes-assistant` (doc 08)
drafts only from bullet points; the transcript (CNT-5) is a far better input.

**Approach**: one agent, `lesson-transcript-draft` (doc 08 registry), walks a fixed analysis tree
over the transcript and returns a proposal; nothing reaches the lesson until the teacher applies it.

```
0 Gate      guitar lesson? (else everything empty)
1 Lesson    3–6 word topic → lessons.title (only when empty)
2 Songs     per song: heard title (mishearing fixed) → catalog match (known songs first, then fuzzy
            bigram on title ± artist) | new draft song · role practiced/reviewed/homework/mentioned
            · status to_learn…mastered → lesson_songs (repertoire follows via trigger)
            · student-specific notes → lesson_songs.notes · song facts (capo, strumming) proposal only
3 Homework  explicit or confident → assignments (checklist ≤20, due = next lesson, student notified)
4 Skills    catalog names → student_skills (developing|progressing|proficient|mastered)
5–7 Notes   technique · theory · went well / needs work · other → appended to lessons.notes
8 Teacher   promises ("wyślę ci tabulaturę") — shown, never written
9 Profile   taste/goals, nothing sensitive — shown, never written
10 Logistics rescheduling/payments — shown, never written
11 Ignore   small talk, swearing, people in the room
```

Every item carries `confidence` + a paraphrased `evidence`. Defaults pre-tick only confident,
catalog-backed items; mentions, guesses and unmatched reviewed songs need a click. Invalid enum
values from weaker models degrade to "not pre-ticked" rather than failing the draft. Student
and teacher names — including Polish diminutives (Jakub → Kuba) and inflections — are replaced
before the text leaves; `ai_generations` logs metadata only. Marking the lesson COMPLETED is
opt-in because it queues the recap email. The database function `apply_lesson_draft` writes the
whole draft and marks it `applied` in one transaction: it applies once, and a failure writes nothing
and leaves it `ready`. An empty note keeps the one already stored on the song or the skill.
**Files**: `lib/ai/agents/lesson-transcript-draft*.ts` · `lib/ai/schemas/lesson-transcript-draft.ts` ·
`lib/services/lesson-transcript-draft*.ts` · `schemas/LessonDraftApplySchema.ts` ·
`app/api/lessons/[id]/transcript-draft/(apply/)route.ts` · `app/dashboard/lessons/transcript-draft-actions.ts` ·
`components/lessons/detail/LessonDetail.TranscriptDraft*.tsx` · migration
`20261019100000_lesson_transcript_drafts.sql`, `20261231230000_apply_lesson_draft.sql`. **Accept**: on the owner's 2026-10-18 lesson
(kept out of the repo) the draft proposes _Now I'm Here_ and _Cocaine_ with statuses and
per-song tips, homework _Blitzkrieg Bop_ (from the misheard "Blitzkrieg Pub"), skills palm
muting + power chords, the teacher's "send the tabs" promise — and no names, no small talk.

## Test plan

- No dedicated E2E (parked domain; `reference/E2E_JOURNEYS.md` has no content-pipeline journey —
  A3.2 covers song attachments). When CNT-1 lands, add one journey: open Production tab → create
  post → enter metrics → snapshot persisted.
- **Unit/integration**: `/api/content/*` handler tests (Zod contracts in
  `schemas/ContentPostSchema.ts`, `schemas/HashtagSetSchema.ts`); `sync_song_video_published_flag`
  rollup belongs in a Jest integration test against local Supabase.

## Open questions

- ~~CNT-5/6: transcripts quote students and third parties by name. Local-model-only (Ollama)
  for mining, or acceptable to send to OpenRouter with names stripped?~~ Cloud model with names
  stripped (owner decision 2026-10-14). Note: the registry path follows `AI_PROVIDER` (OpenAI in
  dev), the structured-output path always uses OpenRouter — see CNT-8.
- ~~CNT-6: should a "new" song created from a mention be `is_draft = true` until the teacher
  fills chords, or a normal row?~~ Draft (`is_draft = true`) — CNT-8 apply does this.
- Does `drive_files` eventually absorb `song_videos`' storage columns (one attachment model), or
  do recordings stay a separate table because of the production workflow fields? Revisit when the
  pipeline is unparked.

## References

- Superseded: `docs/specs/09-content-production.md` (deleted 2026-07-18; git history)
- Code: `components/songs/production/*`, `app/api/content/*`, `app/api/drive/files*`,
  `lib/services/drive-video-sync.ts`, `app/api/cron/drive-video-scan`
- Transcripts: `app/api/transcripts/ingest/route.ts`, `lib/services/lesson-transcripts.ts`,
  `lib/services/lesson-transcript-matching.ts`, `components/lessons/detail/LessonDetail.Transcript.tsx`,
  migration `20261014150000_lesson_transcripts.sql`
- Schema: `supabase/baseline/cloud_schema_2026-06-22.sql` (5 tables +
  `sync_song_video_published_flag`)
- Seed dataset: [reference/TIKTOK_CHANNEL_DATA.md](reference/TIKTOK_CHANNEL_DATA.md) — real
  `@justmeandguitars` capture mapped onto this domain (CNT-4)
- Related domains: songs (03) for Spotify matching; admin (10) for the drive-scan cron
