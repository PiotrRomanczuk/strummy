---
created: 2026-07-18
updated: 2026-12-24
domain: Chords, Theory & Fretboard
tables:
  [
    chord_quiz_attempts,
    chord_srs,
    theoretical_courses,
    theoretical_lessons,
    theoretical_course_access,
    theoretical_lesson_progress,
    theoretical_lesson_questions,
  ]
maturity: mixed
---

# Chords, Theory & Fretboard

## Purpose

Three self-service learning tools orbiting the core loop, all currently hidden from navigation:

1. **Chord quiz + SRS** — students identify chord diagrams; every answer feeds an SM-2 spaced
   repetition schedule per chord, so weak chords come back sooner.
2. **Theory LMS** — a mini course platform (courses → ordered lessons, publish flags, explicit
   per-student access grants) authored by the teacher.
3. **Fretboard explorer** — a pure client-side chord/scale visualizer with **no tables** (no
   persistence by design; documented here because it shares the domain).
4. **Chord map** (2026-11-22) — from the songs a student has worked on, the chord shapes they
   know; over the whole catalogue, the songs they can play today and the one new shape that
   opens the most. First of the "Mapa nauki" views (CHT-3 … CHT-6 below). Owns no table.

## Data model

DDL: `supabase/baseline/cloud_schema_2026-06-22.sql`. `chord_srs` added by migration
`20260619200001_chord_srs.sql`.

| Table                          | Role                                                                                                                                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chord_quiz_attempts`          | Append-only answer log: `student_id`, `chord_id` (text key into the static `CHORD_SHAPES` library — **not** a DB FK), `selected_answer`, `is_correct`, optional `response_time_ms`.               |
| `chord_srs`                    | One row per (student, chord): SM-2 state — `repetitions`, `interval_days` (real), `ease_factor` (default 2.5), `next_review_at`, `last_reviewed_at`. "Due" ≡ `next_review_at <= now()`.           |
| `theoretical_courses`          | Course shell: title/description/cover, `level`, `created_by`, `is_published` + `published_at`, `sort_order`, soft delete `deleted_at`.                                                            |
| `theoretical_lessons`          | Ordered content pages per course: `content` text (markdown-ish), `excerpt`, own `is_published`, `sort_order`, soft delete.                                                                        |
| `theoretical_course_access`    | Explicit grant: (course_id, user_id, granted_by, granted_at). A student sees a course only if **published AND granted**.                                                                          |
| `theoretical_lesson_progress`  | One row per (lesson, student) once the chapter is open: `opened_at`, `opened_by` (the teacher, when opened ahead of the order), `completed_at`. Written only by the `theory_*` functions.         |
| `theoretical_lesson_questions` | One row per question a student asked under a chapter, with the course author's answer (`answer`, `answered_by`, `answered_at`). Written only by `theory_ask_question` / `theory_answer_question`. |

## Behavior & rules

### Chord quiz session

`components/skills/ChordQuiz/` (`useChordQuiz`, question/results subcomponents,
`ChordDiagram`) runs a client-side session over the static chord-shape library, then submits the
whole session in one round-trip: `submitChordQuizSession` (`app/actions/chord-quiz.ts`) validates
via `ChordQuizSessionSchema`, inserts the attempt batch (student_id always from the session,
never the payload), and calls `updateChordSRSBatch`.

### Streak, daily goal and history

Days of play are counted in the database: `chord_quiz_days(student)` returns one row per Warsaw
calendar day (answers, right answers, rounds), with the caller's rights. The quiz home and the
history build the streak, today's numbers and the heatmap from it. Never count days from the
answers themselves: the API returns at most 1000 rows, and a 60-day streak read as 34.

### SM-2 scheduling (`lib/music-theory/srs.ts`)

Simplified binary-quality SM-2: **incorrect** → repetitions reset to 0, interval 1 day, ease
−0.2 (floor 1.3); **correct** → interval 1 day, then 6, then `round(interval × ease)`;
repetitions +1, ease unchanged. New chords start due immediately (`newSRSCard`). Time is injected
(`nowMs`) for testability. `app/actions/chord-srs.ts` exposes `getChordsDueCount`,
`getDueChordIds` (≤30, soonest-due first), and the batch upsert.

### Review mode

The quiz page offers a **review toggle** when the student has due chords: review mode limits the
question set to the due chords (E2E C1.3–C1.5). There is no separate review surface, no due-count
nudge anywhere outside the quiz page itself (CHT-1).

### Theory LMS

`app/dashboard/theory/actions.ts` carries the full CRUD: courses and lessons
(create/update/delete with publish flags and sort order), plus `get/grant/revokeCourseAccess`.
Authoring components live in `components/theory/` (course form, lesson form, access manager,
chapter reader).

**Music blocks in a chapter.** A chapter is Markdown; a fenced code block with one of these names
is drawn by the reader instead of shown as text (`components/theory/reader/blocks/`). A block that
does not parse stays a code block, so a typo is visible.

| Block   | Body                                                                 | Draws                                                     |
| ------- | -------------------------------------------------------------------- | --------------------------------------------------------- |
| `bars`  | optional `keys: A, E, G`, then one degree per bar (`I I IV V`, `\|`) | a grid of bars; with keys, a switch that names the chords |
| `chord` | one `Name shape` per line (`Am x02210`, `C 8-10-10-9-8-8`), up to 4  | chord diagrams side by side                               |
| `strum` | optional metre (`4/4`), then `D`, `U` or `-` per slot                | arrows with the count; `-` is a move without a hit        |
| `check` | question, a `---` line, answer                                       | a question whose answer shows on request                  |

Keys and chord roots are written with English note names (`B`, `Bb`); the reader shows them in the
user's naming (`H`, `B` in Polish).

**Courses kept in the repo.** Course text is a directory of chapter files (`NN-name.md`: `title` and
`excerpt` in the frontmatter, Markdown below) under `scripts/backfill/`; a course script lists the
course's title, description and level and calls `theory-course-import.ts`, which writes them to
`theoretical_courses` and `theoretical_lessons`. New rows are drafts unless `--publish` is given; a
re-run updates chapters by title and never deletes. Scripts: `2026-12-theory-scales-course.ts` (one
course), `2026-12-theory-lesson-courses.ts` (five: warm-up and technique, chords and rhythm,
scales and arpeggios, blues, rock licks) and `2026-12-theory-notebook-course.ts` (the course first
written in the app and already published: importing it updates its eight chapters in place). Run
with `--dry-run` first.

**Interactivity review.** Every chapter is checked for what the student can play, hear or click
instead of only read, and ships with at least one interactive block (`fretboard`, `bars`, `chord`,
`strum` or `check`). A plain-text tab does not count. Enforced for the courses kept in the repo by
`scripts/backfill/theory-lesson-courses.test.ts` (`interactiveBlocks` in
`theory-course-core.ts`); a chapter written in the app is not checked.

### Chapter progress

Chapters of a course open in order for a student (`20261221120000_theory_lesson_progress.sql`).
`theoretical_lesson_progress` holds one row per student and opened chapter; the database
remembers which chapters are open and which are finished, not "the number the student is on",
so the author can add or reorder chapters of a course in progress and nothing closes.

A published chapter is open when it has a row, when a later chapter of the course has one (a
chapter added or moved before the student's position is open and shown as "new"), or when it is
the first published chapter. Finishing a chapter (`theory_complete_lesson`) opens the first
closed one once no opened chapter is left unfinished; "finished" can be taken back
(`theory_uncomplete_lesson`) and the chapter stays open. The course author or an admin opens the
next chapter for one student ahead of the order (`theory_unlock_next_lesson`). Students who had
a course before the table existed keep every published chapter (one-time backfill).

The student's course page and reader take the chapter list from `theory_course_outline`
(locked chapters by title only); the reader ends with "finish and go on"
(`app/dashboard/theory/progress-actions.ts`, `components/theory/reader/ChapterReader.Finish.tsx`).
The "Student access" card shows each student's finished and open chapters with "Unlock next"
(`components/theory/theory-progress.helpers.ts`).

### Chapter questions

A student asks the course author about a chapter, under the chapter
(`20261221140100_theory_lesson_questions.sql`). `theoretical_lesson_questions` holds one row per
question with at most one answer. The student asks through `theory_ask_question` — only under a
chapter of a granted course that is open for them, and with at most five of their questions
under one chapter waiting for an answer (parallel requests queue on an advisory lock,
`20261223090000_theory_ask_question_lock.sql`). The course author or an admin answers, or corrects the
answer, through `theory_answer_question`.

The student's thread and field are the card under the chapter
(`components/theory/questions/ChapterQuestions.tsx`); the author's list of every question of a
course, with a "without an answer" filter and the answer in place, is on the course page
(`CourseQuestions.tsx`), shown to the author and admins only. Actions: `app/dashboard/theory/question-actions.ts`.

Both sides are told in the app only, never by e-mail (owner decision 2026-12-21): the author
when a student asks (`theory_question_asked`), the student for the first answer
(`theory_question_answered`). The notice honours the recipient's preference for its type
(`lib/services/theory-question-notify.ts`).

### Access (RLS)

- `chord_quiz_attempts` / `chord_srs`: students insert/read/update own rows; staff read all
  (`Staff read all SRS state`, staff attempts select). No delete policies — history is
  append-only.
- `theoretical_courses`: staff see all non-deleted (`tc_select_admin`/`tc_select_teacher`);
  students only `is_published AND deleted_at IS NULL AND` an access-grant row exists
  (`tc_select_student`). Insert staff-only; update/delete creator-or-admin. Lessons and access
  rows follow the same pattern (`tl_*`, `tca_*` — students read own grants). A student reads a
  lesson only when it is also open for them (`theory_lesson_is_open`).
- `theoretical_lesson_progress`: read by its student, the course author and admins
  (`tlp_select`); no write policy — every write goes through the `theory_*` definer functions.
- `theoretical_lesson_questions`: read by the student who asked, the course author and admins
  (`tlq_select`); no write policy — asked and answered through the two definer functions.

### Fretboard

`components/fretboard/` (`useFretboardExplorer`, board/controls/info panel) — chord and
scale selection, transposition, all client-side. No writes, no reads, no RLS involvement.

### Chord map

- **Shapes** — `lib/music-theory/chord-shape.ts` reads `songs.chords` (hand-typed: `"Am, G"`,
  `"{G,e,b,C}"`, Polish `fis`/`h`/`H`, section labels, repeat marks) into guitar shapes: the
  root, enharmonics unified, plus major/minor/dim; 7ths, sus, add and slash basses fold into the
  triad. A field holding anything that is not a chord, or more than 10 shapes, is unreadable and
  the song is left out (386 of 402 filled fields read, 2026-11). Chords are taken as written —
  a sheet with a capo already names the shapes.
- **Known shapes** — `getKnownShapes` (`lib/services/chord-map-queries.ts`): songs of the
  student's lessons (any status) ∪ repertoire past `to_learn`, de-duplicated by song.
- **The map** — `buildChordMap` (`lib/services/chord-map.ts`, pure): playable songs, songs one
  shape away grouped by that shape, a tile per shape used ≥ 2 times. Clicking a tile is a
  client-only "what if"; nothing is written.
- **Access** — no new RLS: every signed-in user reads active songs, a student their own lessons
  and repertoire, a teacher their students'. The student page is off until the teacher turns on
  the `chord-map` student feature (`lib/config/student-features.ts`).

## UI surfaces

| Surface                                                                           | Route                                                                             | State                                                                                                                                                  |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chord quiz (with SRS review toggle)                                               | `/dashboard/skills/chord-quiz` → `components/skills/ChordQuiz/`                   | routed + working, but **no nav link** (parent "Skills" item is nav-hidden and the hub page is a stub) — URL-only                                       |
| Skills hub                                                                        | `/dashboard/skills`                                                               | **stub** ("Coming soon"); `skills` in `CORE_LOOP_HIDDEN_ITEMS`                                                                                         |
| Theory: course list, course detail, lesson reader, new/edit forms, access manager | `/dashboard/theory`, `/[courseId]`, `/[courseId]/[lessonId]`, `new`/`edit` routes | **nav-hidden** (`theory` hidden for both teacher and student menus) but fully routed                                                                   |
| Fretboard explorer                                                                | `/dashboard/fretboard` → `components/fretboard/`                                  | **nav-hidden** since 2026-12-29 (`SHOW_TOOL_PAGES`), open by address; before that in teacher "Tools" (2026-07-19) and student "Resources" (2026-08-01) |
| Chord map (student)                                                               | `/dashboard/chord-map` → `components/chord-map/`                                  | **nav-hidden**: per-student feature `chord-map`; linked from "My Repertoire" when on, else redirects there                                             |
| Chord map (teacher, one student)                                                  | `/dashboard/users/[id]/chord-map`                                                 | mounted — link in the student header actions                                                                                                           |

## Gaps & planned work

Scope frame: the chord-quiz surfacing bundle (CHT-1 + CHT-2, with ASG-4 in doc 06) shipped
2026-07-22, ahead of the "wait for real usage data" gate — see [90-roadmap.md](90-roadmap.md)
§Tranche 3. THY-1 below remains genuinely blocked, on content authoring rather than on usage.

**Surfacing mechanism (grill 2026-07-22).** Theory and the chord quiz graduate out of
`nav-hidden` by attaching to the **teacher-driven loop** — a tool earns a nav reveal once a
teacher can direct it and see its outcome (chord quiz → real score + SRS state; theory → a
read-receipt). The chord quiz was the first tool through this door, surfaced via **assignable
chord drills** (ASG-4, doc 06) and revealed in nav on 2026-07-22; theory still waits on content
authoring (THY-1). **The fretboard took a different, simpler path**: being self-contained and
needing no data at all, it cleared the lower "clicked through end to end" bar instead — revealed
to teachers 2026-07-19 and to students 2026-08-01 (`components/navigation/menu.constants.ts:58,203-209`).
It remains stateless by design (no result to weave into the teacher-driven loop), which is fine
for a self-study tool that isn't gated on one.

_Shipped 2026-07-22: CHT-1 (SRS due-count nudge on the skills hub) · CHT-2 (skills hub rebuilt; `skills` revealed in nav)._

### THY-1 · Theory LMS activation (v1.1)

Concept: decide whether the theory platform joins the student surface at all. Everything is
built (CRUD, publish flags, grants, reader) but nav-hidden with no real content. Before
unhiding: author at least one real course; test the student path (published + granted) end to
end; fix discoverability (grant flow lives on the course page, easy to forget → student sees
nothing). Open design questions: content format commitment (plain text/markdown in
`theoretical_lessons.content` — no renderer contract is documented); **no completion tracking
exists** (no read/progress table — is "read" state needed, or is theory reference material?);
per-lesson vs per-course publish semantics (both flags exist — the interaction is undocumented).

**Grill 2026-07-22:** theory surfaces through its **own `theoretical_course_access` grant model
plus a lightweight read-receipt** — that settles the "read state needed?" question (yes, a
receipt, not full progress tracking) — and explicitly **not** through the assignment system (ASG-4
is chord-only). Theory is **not** the first v1.1 slice: activation stays blocked on **content
authoring** (a content problem, not code), so it trails the chord-quiz slice.

### CHT-3 · "What next" tree (Mapa nauki, view 2)

Missing: the student stands on a song and sees two or three branches, each one new thing — another
song with no new shape, or one of the shapes that opens the most. Picking a song extends a path.
Approach: reuse `buildChordMap`; the branch songs come from `playable` and the top `next` entries.
Open: does a pick become a song request to the teacher or a `to_learn` repertoire row? Files:
`components/chord-map/`. Accept: a path of three picks recomputes the branches each time.

### CHT-4 · "Same progression" (Mapa nauki, view 3)

Missing: songs grouped by their degree progression (I–V–vi–IV …) across keys. The progressions
live in `song_analyses.analysis.harmony.progressions`, readable by staff only. Approach: a
`security definer` function returning only the progression and the song id for active songs
(migration). Accept: a student sees the progressions of the catalogue, never another column.

### CHT-5 · Strum patterns with a counter (Mapa nauki, view 4)

Missing: the catalogue's guitar strum patterns, the songs using each, and a count-in at a chosen
tempo. Source: the guitar rhythm in `song_analyses.analysis.rhythm` (per-bar patterns once the
library is re-analysed) — same `security definer` read as CHT-4. Accept: a pattern plays with
↓/↑ and "1 i 2 i" at 50–140 BPM.

### CHT-6 · "I know this shape too"

Missing: the map's tiles are a what-if; a shape learned outside lessons is forgotten on reload.
Approach: table `student_known_shapes` (student writes through an RPC, ADR-0001) merged into
`getKnownShapes`. Gated by the Tranche 3 rule: new schema, so only after the map is used.

### Theory's nav absence is deliberate — not a gap

Raised as a finding in the 2026-07-27 click-through audit ("`/dashboard/theory` and its whole route
family render for a teacher but nothing links to them"), then **closed on inspection**: `theory` is
listed in `CORE_LOOP_HIDDEN_ITEMS` in `components/navigation/menuConfig.ts`, commented "Built, but
no seeded course content yet". The hiding is intentional and already recorded in code, so there is
nothing to fix — noted here so the same observation isn't re-filed.

The one real tension worth remembering when THY-1 is picked up: the surface a teacher would use to
**author** the missing content is itself hidden pending that content. Whoever starts THY-1 should
un-hide it for teachers first (the student-facing reveal stays gated on THY-1 proper).

## Test plan

Journey catalog: `reference/E2E_JOURNEYS.md` §B8.5 (quiz attempt logged), §A11.1 (fretboard).

- **E2E (exist)**: `tests/e2e/student/chord-quiz-srs.spec.ts` — C1.1 quiz page loads (not Coming
  Soon), C1.2 answer + advance, C1.3 no review toggle without SRS state, C1.4 toggle appears when
  chords seeded due, C1.5 review limited to due count, C1.6 admin access.
- **E2E (missing)**: theory has **zero** E2E coverage (author→publish→grant→student-reads is the
  journey to add when THY-1 activates); fretboard render journey A11.1.
- **Unit**: `lib/music-theory/srs.ts` interval/ease math (time-injected — cover reset, 1→6→round
  progression, ease floor); `components/skills/ChordQuiz/chord-quiz.helpers.unit.test.ts`
  (exists). Chord map: `lib/music-theory/chord-shape.unit.test.ts` (real `songs.chords`
  values), `lib/services/chord-map.unit.test.ts`, `components/chord-map/ChordMap.test.tsx`
  (what-if toggle, ranking, start over).
- **Integration/RLS**: chord tables own-row vs staff-read policies; theory student visibility
  (unpublished-but-granted and published-but-ungranted must both yield zero rows).

## Open questions

- `chord_id` is an app-level string key into `CHORD_SHAPES` with no DB referent — renaming or
  removing a shape orphans SRS rows silently. Accept (document the key as append-only) or add a
  chords reference table someday?
- Attempts and SRS state are kept forever with no retention policy — fine at studio scale;
  revisit only if the quiz sees real use.
- Should fretboard/theory/skills remain URL-reachable while nav-hidden, or be access-gated until
  their v1.1 activation? (Current stance: reachable-but-hidden is acceptable because none of them
  can corrupt core-loop data.)

## References

- DDL: `supabase/baseline/cloud_schema_2026-06-22.sql`; migration
  `20260619200001_chord_srs.sql`
- Logic: `lib/music-theory/srs.ts` ·
  Actions: `app/actions/{chord-quiz,chord-srs}.ts`, `app/dashboard/theory/actions.ts`
- UI: `components/skills/ChordQuiz/`, `components/theory/`,
  `components/fretboard/`, routes under `app/dashboard/{skills,theory,fretboard}/`
- Nav gating: `components/navigation/menuConfig.ts` (`CORE_LOOP_HIDDEN_ITEMS`)
- Related: doc 04 (practice/BPM), doc 10 (admin chord-analysis stats), `reference/E2E_JOURNEYS.md`
