import { isAiEnabled } from './ai';

/**
 * Frontend feature flags — progressive reveal of surfaces in the UI.
 *
 * These gate *visibility only*. Routes, server actions, and API endpoints stay
 * intact behind the scenes, so flipping a flag back to `true` restores the
 * feature everywhere it is referenced with no other changes.
 */

/**
 * Master switch for all AI-powered UI.
 *
 * When `false`, hides:
 *  - the "AI Assistant" and "AI Chat" sidebar items (see `menuConfig.ts`)
 *  - the in-form AI generators: lesson notes, song notes, assignment
 *    suggestions, and the draft from a lesson recording
 *
 * The post-lesson summary stays: the teacher writes it by hand or fills it in
 * from the lesson's own data.
 *
 * It follows the server switch in `lib/config/ai.ts` (NEXT_PUBLIC_AI_ENABLED,
 * off by default since 2026-12-29): a visible button always has a model behind
 * it, and a hidden one is also refused on the server.
 */
export const SHOW_AI_FEATURES = isAiEnabled();

/**
 * Master switch for every practice-tracking surface.
 *
 * When `false`, hides:
 *  - the "Practice Log" sidebar item and its demo-tour step
 *  - the student's "Practice time" stat on a song page
 *  - the teacher's student-detail practice tab, 14-day chart, total-practice
 *    stat, and the practice-derived health badge / reach-out prompt
 *  - the teacher dashboard's "Needs attention" card (at-risk is defined purely
 *    as days-since-practice) and practice rows in the activity feed
 *  - the parent dashboard's practice card, day-streak chip, and weekly-minutes
 *    chip (all three read off `practice_sessions`)
 *  - the practice-minutes column in the student's repertoire list
 *
 * Turned off 2026-07-31 as "did not earn its place", then turned back on
 * 2026-08-19. That judgement was made before the first real students were
 * onboarded, so it rested on no usage data. The competitive review of My Music
 * Staff (docs/analysis/2026-08-19-mymusicstaff-competitive-analysis.md §1.3)
 * found they build the paying parent's sense of value on exactly this feature,
 * while Strummy's version is the richer one — it logs tempo and ties a session
 * to a song, which theirs does not. Re-evaluate on real usage, not before.
 *
 * Visibility only: `/dashboard/practice` resolves by direct URL either way, the
 * server actions and `practice_sessions` rows are untouched, and flipping this
 * restores or hides every surface above with no other change.
 */
export const SHOW_PRACTICE_FEATURES = true;

/**
 * The parts of the lesson screens beyond the core (date, student, held or not,
 * songs, notes, homework, summary).
 *
 * When `false`, hides:
 *  - on a lesson: the recording's transcript and the draft made from it, the
 *    change history, the earlier lessons with the student, and each song's
 *    history from earlier lessons (the page does not even query them)
 *  - in the lesson form: the live preview beside the fields
 *
 * Off since 2026-12-29 (owner decision): other teachers try the core first,
 * extras come back after their feedback. Visibility only: the components, the
 * queries and the stored rows stay, and `true` brings everything back.
 */
export const SHOW_LESSON_EXTRAS: boolean = false;

/**
 * The parts of the song page beyond the core (title, key, capo, tempo, chords
 * and sections, lyrics, tablature, notes, recordings, links, learners and the
 * student's stage).
 *
 * When `false`, hides:
 *  - the harmony, techniques, chord sources, transcription and song map cards
 *  - the Production tab
 *  - the usage, exercises and related songs cards
 *  - the "Song card" button and the level suggested from the recording
 *  - the per-student "Theory on the song page" switch (see `student-features.ts`)
 *
 * Off since 2026-12-29 (owner decision): other teachers try the core first,
 * extras come back after their feedback. Visibility only: a hidden part is not
 * queried, `/dashboard/songs/[id]/card` still opens by its address, and `true`
 * brings everything back.
 */
export const SHOW_SONG_EXTRAS: boolean = false;

/**
 * The menu entries beyond the core: Exercises, Fretboard, Skills (a student's
 * Practice Tools) and My Skills.
 *
 * When `false`, they are left out of the sidebar and the phone's "More" sheet.
 * The pages still open by their address, and links to them from elsewhere (a
 * chord drill in an assignment, for example) still work. An environment that
 * runs a chosen set of modules (`NEXT_PUBLIC_ENABLED_MODULES`) keeps them: the
 * menu is the only way into a module picked on its own.
 *
 * Off since 2026-12-29 (owner decision): other teachers try the core first,
 * extras come back after their feedback.
 */
export const SHOW_TOOL_PAGES: boolean = false;

/**
 * The parts of an assignment beyond the core (student, song, text, due date,
 * title, steps, chord drill).
 *
 * When `false`, hides:
 *  - templates: the link on the list, "start from template" and "also save as
 *    template" in the form, "Save as template" on an assignment
 *  - the submission type, in both forms, the preview and on the assignment
 *  - the daily target, in both forms, the preview, on the assignment and in the
 *    student's practice log; "Today's practice" on the student's home counts
 *    each piece as the default length
 *
 * Off since 2026-12-29 (owner decision): other teachers try the core first,
 * extras come back after their feedback. Visibility only: editing an assignment
 * keeps its stored target and submission type, the template pages still open by
 * their address, and `true` brings everything back.
 */
export const SHOW_ASSIGNMENT_EXTRAS: boolean = false;
