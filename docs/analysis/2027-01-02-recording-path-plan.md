# Recording Path Implementation Plan

**Date**: 2027-01-02

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An owner-only screen that shows the beginner path in order, which steps are recorded, and the next one to record.

**Architecture:** The path is data in `lib/songs/recording-path/`. A pure function joins it with the catalogue and the owner's rows of `song_recordings` into a view; a server-only service reads the two tables; a page under `/dashboard/admin` renders the view and reuses the existing "+ Dodaj" dialog. Nothing new is stored.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, next-intl, Zod, Supabase (read only), Jest, React Testing Library.

**Spec:** `docs/analysis/2027-01-02-recording-path-design.md`

## Global Constraints

- Branch `feature/recording-path` from `origin/dev`; one PR into `dev`. No co-author lines in commits.
- No migration, no new table, policy or grant.
- `.tsx` at most 200 lines, other files 150, function bodies 50; no `any`; no `style={{…}}`; controls only from `components/ui/`; `<h1>` only through `ListPageHeader`.
- Every visible string that is not path content is in both `messages/pl.json` and `messages/en.json`.
- Below 768 px every control is at least 44 px high; nothing scrolls sideways at 375 px.
- A state is always an icon plus words, never colour alone.
- Dates are written in the `Europe/Warsaw` zone.
- Tests that write to the dev database delete exactly their own rows, also when they fail.
- The repo is public: no student names, production details or secrets.

## Review Focus

1. Another teacher's recording of a song on the path must not pass the owner's step. Test in Task 2.
2. The catalogue has the song under other capitals or without the apostrophe ("Zawsze Tam Gdzie Ty", "Knockin on Heaven's Door"): the step is still found; "Wonderwall" by Ryan Adams is not the step. Test in Task 1.
3. The song is in the catalogue twice and the recording hangs on the newer copy: the step is passed once and "+ Dodaj" goes to that copy. Test in Task 1.
4. The database does not answer: an error, never a path with 0 recordings. Test in Task 2.
5. All ready steps are recorded while exercises still wait: the card says so instead of pointing at a step without a place for the link. Tests in Tasks 1 and 4.

---

### Task 1: The path and the view built from it

**Files:**

- Create: `lib/songs/recording-path/recording-path.types.ts`, `beginner-path.ts`, `build-recording-path.ts`
- Test: `lib/songs/recording-path/beginner-path.test.ts`, `build-recording-path.test.ts`

**Interfaces:**

- Consumes: `normaliseSongText(value: string | null): string` from `lib/data-quality/song-checks.ts`; `RecordingKind`, `RECORDING_KINDS` from `schemas/SongRecordingSchema.ts`; `patternExercises()` from `lib/exercises` (test only).
- Produces:

  ```ts
  type PathStep =
    | { type: 'song'; title: string; author: string }
    | { type: 'exercise'; title: string; exerciseKey: string | null }; // null: not written yet
  interface RecordingPathLevel { id: 'beginner'; stages: { title: string; steps: PathStep[] }[] }

  interface CatalogueSong { id: string; title: string; author: string | null; exerciseKey: string | null }
  interface PathRecording { id: string; songId: string; kind: RecordingKind; url: string; createdAt: string }

  type StepState = 'recorded' | 'ready' | 'not_written' | 'not_loaded' | 'not_in_catalogue';
  interface PathStepView { key: string; title: string; author: string | null; state: StepState; songId: string | null; recordings: PathRecording[] }
  interface RecordingPathView {
    levelId: 'beginner';
    stages: { title: string; steps: PathStepView[] }[];
    done: number; total: number; percent: number;
    next: { step: PathStepView; stageNumber: number; stageTitle: string } | null;
    offPath: { recording: PathRecording; title: string; author: string | null }[];
  }

  BEGINNER_PATH: RecordingPathLevel
  buildRecordingPath(level: RecordingPathLevel, catalogue: CatalogueSong[], recordings: PathRecording[]): RecordingPathView
  ```

  `catalogue` comes oldest first; the builder keeps that order.

- [ ] **Step 1: Failing tests of the builder**, on a small level of its own (two stages, a song and an exercise each):
  - `full` and `slow` pass a step; `fragment` and `short` are listed in `recordings` and leave it `ready`.
  - States: `exerciseKey: null` → `not_written`; a key with no row → `not_loaded`; a song with no row → `not_in_catalogue`; the row exists → `ready`.
  - `Zawsze Tam Gdzie Ty` / `LADY PANK` matches the step `Zawsze tam gdzie Ty` / `Lady Pank`; `Knockin on Heaven's Door` matches `Knockin' on Heaven's Door`; the same title by another author does not.
  - Two copies: recording on the second → one passed step, `songId` is the second; no recording → `songId` is the first.
  - `next` skips a waiting step and a recorded one and carries the stage's number and title; it is `null` when nothing is ready.
  - 1 of 4 passed → `done: 1, total: 4, percent: 25`; waiting steps are in `total`.
  - `offPath` holds recordings of other catalogue songs, newest first; a recording of a song that is not in the catalogue is in neither place.
  - Recordings of a step come in the order of `RECORDING_KINDS`, then oldest first.
- [ ] **Step 2: Run** `npm test -- lib/songs/recording-path` — expected: FAIL, module not found.
- [ ] **Step 3: Implement** `recording-path.types.ts` and `build-recording-path.ts`.
- [ ] **Step 4: Failing test of the list**: no step occurs twice, and every `exerciseKey` is one of `patternExercises()`. Run — FAIL.
- [ ] **Step 5: Write** `beginner-path.ts` from the table in the spec. Run — PASS.
- [ ] **Step 6: Commit** `feat(songs): the recording path and what counts as passed`.

### Task 2: Reading the owner's path

**Files:**

- Create: `lib/services/song-recording-path.ts`
- Test: `lib/services/song-recording-path.rls.test.ts`
- Modify: `jest.config.rls.ts` (coverage lock), `scripts/ci/.changed-coverage-exceptions.json`

**Interfaces:**

- Consumes: Task 1; `fetchAllRows` from `lib/services/fetch-all-rows.ts`.
- Produces: `getRecordingPath(profileId: string, level?: RecordingPathLevel): Promise<RecordingPathView>`; the level defaults to `BEGINNER_PATH`; a failed read throws.

- [ ] **Step 1: Failing tests** with `seedTwoTeachers`, a level made of this run's own songs:
  - teacher A's `full` recording passes the step for A and not for B; B's recording of the next song does not pass it for A.
  - a deleted song is `not_in_catalogue` and its recording is not in `offPath`.
  - a row with the step's `exercise_key` makes an exercise `ready`.
  - a failing `songs` read and a failing `song_recordings` read each reject (`withFailingRequest`).
- [ ] **Step 2: Run** `npm run test:rls -- song-recording-path` — expected: FAIL.
- [ ] **Step 3: Implement**: both reads under the caller's session, in parallel, songs with `deleted_at is null` ordered by `created_at, id`, recordings with `created_by = profileId`.
- [ ] **Step 4: Run** — PASS, leak check clean. Lock the coverage.
- [ ] **Step 5: Commit** `feat(songs): read the recording path of one teacher`.

### Task 3: The "+ Dodaj" button can name its song

**Files:**

- Modify: `components/songs/recordings/SongRecordingsCard.AddButton.tsx`, `messages/{pl,en}.json` (`SongRecordings.addNamed`)
- Test: `components/songs/recordings/SongRecordingsCard.test.tsx`

**Interfaces:**

- Produces: `SongRecordingAddButton({ songId, songTitle, isMain }: { songId: string; songTitle?: string; isMain?: boolean })`; `isMain` is the filled, full-size button of the card on top.

- [ ] **Step 1: Failing test**: with `songTitle="Zombie"` the button is found by the name "Add a recording: Zombie" and the dialog has that title; without it both stay as today.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `npm test -- SongRecordingsCard` — PASS.

### Task 4: The screen

**Files:**

- Create: `components/songs/recording-path/RecordingPath.tsx`, `RecordingPath.Next.tsx`, `RecordingPath.Step.tsx`, `RecordingPath.Parts.tsx` (the title and the link to a recording, shared by the rows), `RecordingPath.OffPath.tsx`; `app/dashboard/admin/recording-path/page.tsx`, `loading.tsx`
- Modify: `messages/{pl,en}.json` (namespace `RecordingPath`)
- Test: `components/songs/recording-path/RecordingPath.test.tsx`

**Interfaces:**

- Consumes: Tasks 1–3.
- Produces: `RecordingPath({ path }: { path: RecordingPathView })`, an async server component.

- [ ] **Step 1: Failing tests**, rendered with `renderServerTree`:
  - the card names the next step, its stage and "4 of 18 · 22%", and its button adds to that song;
  - a recorded step shows its kind and date as a link to the video (`target="_blank"`, `rel="noopener noreferrer"`), and still has the add button;
  - each waiting step says why, and has no add button and no link;
  - nothing ready and not finished → "Everything that can be recorded now is recorded."; finished → "The whole level is recorded.";
  - recordings off the path are listed with their count; the section is absent when there are none;
  - a recording added at 23:30 UTC on 31 December is dated 1 January.
- [ ] **Step 2: Run** `npm test -- recording-path` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(songs): the owner's recording path screen` (Tasks 3 and 4).

### Task 5: The way in, and the guards

**Files:**

- Modify: `components/navigation/menu.constants.ts`, `messages/{pl,en}.json` (`Nav.recording-path`), `components/admin/admin-bar/admin-bar.constants.ts`, `lib/config/modules.ts`, `lib/config/module-map.mjs`
- Test: `__tests__/components/navigation/menuConfig.test.ts`, `app/dashboard/admin/admin-pages.rls.test.tsx`

- [ ] **Step 1: Failing tests**: the admin menu contains `recording-path`, the teacher's does not; the page is in `PAGES`, so every role but admin is turned away.
- [ ] **Step 2: Run** `npm test -- menuConfig` and `npm run test:rls -- admin-pages` — FAIL (the last test of admin-pages already names the unlisted page after Task 4).
- [ ] **Step 3: Implement**, the menu item right after "Utwory". **Step 4: Run** both — PASS.
- [ ] **Step 5: Commit** `feat(songs): the recording path in the admin's menu`.

### Task 6: Gates, a look in the browser, docs

- [ ] `npm run lint`, `typecheck`, `npm test`, `test:rls` for the touched suites, `check:structure`, `check:gates`, `check:lint-baseline`, `npm run build`.
- [ ] On the dev stack as the admin role account: open from the menu, add "Całość" to the next step, see the bar move and the next step change, add a "Short" off the path; 375 px and desktop, light and dark, pl and en. Delete the rows by id.
- [ ] `docs/manual-tests/2027-01-02-recording-path.html` with the screenshots.
- [ ] Blueprint: `SNG-19` in `03-songs-repertoire.md`, its row in `90-roadmap.md`, a pointer in CNT-7.
- [ ] PR into `dev`, independent review, fixes checked again.
