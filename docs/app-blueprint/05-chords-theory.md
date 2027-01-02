---
created: 2026-07-18
updated: 2026-12-31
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

Every answer gets its id in the browser, when it is given. The insert skips ids already stored and
only new answers move the schedule, so "Save again" after a lost reply counts nothing twice. The
button is offered only when another try can help (`canSaveAgain`): a failed save or an ended session,
not a closed drill or a demo account.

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

### The starter course

One shared course marked `theoretical_courses.is_starter` (`20261231140000_theory_starter_course.sql`),
first on the list with the badge "Starter". Its text stays with its author and admins; every teacher
gives it to the students they teach now, sees their progress, opens their next chapter, answers their
questions and takes the course back. Two teachers of one student run it for them together. A course
is one shared row, not a copy per teacher, so corrections reach everybody.

`runs_theory_course_for(course, student)` is the one rule: an admin, the author, or for a published
starter course a teacher with an active `teacher_student_links` row. The access, progress and question
policies, `theory_unlock_next_lesson` and `theory_answer_question` all ask it. When a teacher stops
teaching the student, the student keeps the course and the teacher sees nothing of theirs any more.
A question goes to the student's teachers, and to the author when the student has none
(`whoAnswers`, `lib/services/theory-question-notify.ts`). Only an admin or the server marks a course
(trigger `tr_theoretical_courses_guard_starter`); the import does it with `--starter`.

### A course that is not there, or not given

`getTheoryCourse` and `getTheoryLesson` answer null when there is no such row for the caller and
throw when the read fails, so a failure offers a retry instead of "not found". A student who opens a
published course they were not given reads that it is not available to them:
`theory_course_is_published(course)` (`20261231231020_theory_course_is_published.sql`) answers yes or
no and nothing else about the course. A draft, a deleted course and an unknown id are "no such
course". The course list shows staff how many students have each course they give
(`getCourseReaders`, one query).

### Deleting a course or a chapter

The author or an admin deletes a course from its "More" menu and a chapter from its form. It is a
soft delete through `theory_delete_course` / `theory_delete_lesson`
(`20261231231000_theory_delete_course_and_chapter.sql`): the read policies hide a deleted row, so a
plain update cannot set `deleted_at`. The chapters go with their course. Both functions return false
when nothing was deleted, whether the row is unknown, already deleted or somebody else's.

Every action that writes a course starts with `authorizeTheoryWrite`
(`app/dashboard/theory/theory-action-auth.ts`: teacher or admin, well-formed ids) and answers a
refusal with a code: `forbidden`, `validation`, `not_found` or `unknown`. Whose course it is, the
policies decide.

### Access (RLS)

- `chord_quiz_attempts` / `chord_srs`: students insert/read/update own rows; staff read all
  (`Staff read all SRS state`, staff attempts select). No delete policies — history is
  append-only.
- `theoretical_courses`: staff see all non-deleted (`tc_select_admin`/`tc_select_teacher`);
  students only `is_published AND deleted_at IS NULL AND` an access-grant row exists
  (`tc_select_student`). Every write is the creator's or an admin's: a teacher adds a course
  in their own name, and chapters and access only to their own course (`tl_*`, `tca_*` — students
  read own grants). Another teacher reads the course without the edit buttons and the access list
  (`mayEditCourse`, `app/dashboard/theory/theory-course-author.ts`). A student reads a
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
| Chord quiz (with SRS review toggle)                                               | `/dashboard/skills/chord-quiz` → `components/skills/ChordQuiz/`                   | routed + working; reached from the Skills hub, which is out of the menu since 2026-12-29                                                               |
| Skills hub                                                                        | `/dashboard/skills`                                                               | **nav-hidden** since 2026-12-29 (`SHOW_TOOL_PAGES`), open by address                                                                                   |
| Theory: course list, course detail, lesson reader, new/edit forms, access manager | `/dashboard/theory`, `/[courseId]`, `/[courseId]/[lessonId]`, `new`/`edit` routes | mounted (teacher and student menus) since 2026-12-30                                                                                                   |
| Fretboard explorer                                                                | `/dashboard/fretboard` → `components/fretboard/`                                  | **nav-hidden** since 2026-12-29 (`SHOW_TOOL_PAGES`), open by address; before that in teacher "Tools" (2026-07-19) and student "Resources" (2026-08-01) |
| Chord map (student)                                                               | `/dashboard/chord-map` → `components/chord-map/`                                  | **nav-hidden**: per-student feature `chord-map`; linked from "My Repertoire" when on, else redirects there                                             |
| Chord map (teacher, one student)                                                  | `/dashboard/users/[id]/chord-map`                                                 | mounted — link in the student header actions                                                                                                           |

## Gaps & planned work

Scope frame: the chord-quiz surfacing bundle (CHT-1 + CHT-2, with ASG-4 in doc 06) shipped
2026-07-22, ahead of the "wait for real usage data" gate — see [90-roadmap.md](90-roadmap.md)
§Tranche 3. THY-1 below is about content; the menu no longer waits for it (2026-12-30).

**Surfacing mechanism (grill 2026-07-22).** Theory and the chord quiz graduate out of
`nav-hidden` by attaching to the **teacher-driven loop** — a tool earns a nav reveal once a
teacher can direct it and see its outcome (chord quiz → real score + SRS state; theory → a
read-receipt). The chord quiz was the first tool through this door, surfaced via **assignable
chord drills** (ASG-4, doc 06) and revealed in nav on 2026-07-22; theory followed on
2026-12-30, by owner decision. **The fretboard took a different, simpler path**: being self-contained and
needing no data at all, it cleared the lower "clicked through end to end" bar instead — revealed
to teachers 2026-07-19 and to students 2026-08-01 (`components/navigation/menu.constants.ts`).
Since 2026-12-29 the fretboard and the Skills hub are out of the menu again (`SHOW_TOOL_PAGES`) and open by address.
It remains stateless by design (no result to weave into the teacher-driven loop), which is fine
for a self-study tool that isn't gated on one.

_Shipped 2026-07-22: CHT-1 (SRS due-count nudge on the skills hub) · CHT-2 (skills hub rebuilt; `skills` revealed in nav)._

### THY-1 · Theory LMS activation (v1.1)

Concept: decide whether the theory platform joins the student surface at all. Everything is
built (CRUD, publish flags, grants, reader) and in the menu since 2026-12-30. Still
open: import or publish the courses kept in the repo; fix discoverability (grant flow lives on the course page, easy to forget → student sees
nothing). Open design questions: content format commitment (plain text/markdown in
`theoretical_lessons.content` — no renderer contract is documented); completion
is tracked per chapter (`theoretical_lesson_progress`);
per-lesson vs per-course publish semantics (both flags exist — the interaction is undocumented).

**Grill 2026-07-22:** theory surfaces through its **own `theoretical_course_access` grant model
plus a lightweight read-receipt** — that settles the "read state needed?" question (yes, a
receipt, not full progress tracking) — and explicitly **not** through the assignment system (ASG-4
is chord-only). It was held back for content then;
superseded on 2026-12-30, when it returned to the menu.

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

### Theory is in the menu since 2026-12-30

Owner decision 2026-12-29 (OpenProject #4269): theory belongs to the core that other teachers try
first, so the entry is back for teacher, admin and student; a parent has none. A student with no
granted course sees an empty list that says so.

## Test plan

Journey catalog: `reference/E2E_JOURNEYS.md` §B8.5 (quiz attempt logged), §A11.1 (fretboard).

- **E2E (exist)**: `tests/e2e/student/chord-quiz-srs.spec.ts` — C1.1 quiz page loads (not Coming
  Soon), C1.2 answer + advance, C1.3 no review toggle without SRS state, C1.4 toggle appears when
  chords seeded due, C1.5 review limited to due count, C1.6 admin access.
- **E2E (theory)**: `tests/e2e/teacher/theory-course.spec.ts` (author, publish, grant) and
  `tests/e2e/cross-role/theory-reading.spec.ts` (the student reads).
- **E2E (missing)**: fretboard render journey A11.1.
- **Unit**: `lib/music-theory/srs.ts` interval/ease math (time-injected — cover reset, 1→6→round
  progression, ease floor); `components/skills/ChordQuiz/chord-quiz.helpers.unit.test.ts`
  (exists). Chord map: `lib/music-theory/chord-shape.unit.test.ts` (real `songs.chords`
  values), `lib/services/chord-map.unit.test.ts`, `lib/services/chord-map-queries.rls.test.ts`
  (which songs count as known, on the real database), `components/chord-map/ChordMap.test.tsx`
  (what-if toggle, ranking, start over).
- **Integration/RLS**: chord tables own-row vs staff-read policies; theory student visibility
  (unpublished-but-granted and published-but-ungranted must both yield zero rows).

## Open questions

- `chord_id` is an app-level string key into `CHORD_SHAPES` with no DB referent — renaming or
  removing a shape orphans SRS rows silently. Accept (document the key as append-only) or add a
  chords reference table someday?
- Attempts and SRS state are kept forever with no retention policy — fine at studio scale;
  revisit only if the quiz sees real use.
- Should fretboard/skills remain URL-reachable while nav-hidden, or be access-gated until
  their v1.1 activation? (Current stance: reachable-but-hidden is acceptable because none of them
  can corrupt core-loop data.)

## References

- DDL: `supabase/baseline/cloud_schema_2026-06-22.sql`; migration
  `20260619200001_chord_srs.sql`
- Logic: `lib/music-theory/srs.ts` ·
  Actions: `app/actions/{chord-quiz,chord-srs}.ts`, `app/dashboard/theory/actions.ts`
- UI: `components/skills/ChordQuiz/`, `components/theory/`,
  `components/fretboard/`, routes under `app/dashboard/{skills,theory,fretboard}/`
- Nav gating: `components/navigation/menu.constants.ts` (`hideNonCore`)
- Related: doc 04 (practice/BPM), doc 10 (admin chord-analysis stats), `reference/E2E_JOURNEYS.md`
