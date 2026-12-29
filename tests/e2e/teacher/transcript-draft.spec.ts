import { SHOW_LESSON_EXTRAS } from '../../../lib/config/features';
import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow, seedOwnStudent } from '../../helpers/seed-rows';

/**
 * "Draft from recording" (CNT-8): nothing of the draft reaches the lesson until
 * the teacher approves it. The draft is seeded as the agent stores it — the
 * model call itself is not part of this test.
 */
const RUN = Date.now();
const SONG = `E2E Draft Song ${RUN}`;
const MENTIONED = `E2E Draft Mentioned ${RUN}`;
const HOMEWORK = `E2E Draft Homework ${RUN}`;
const TOPIC = `E2E Draft Topic ${RUN}`;

const draftSong = (title: string, songId: string | null, role: string) => ({
  heardTitle: title,
  heardArtist: null,
  catalogTitle: title,
  role,
  status: 'started',
  sections: ['refren'],
  notes: ['Slow change to F'],
  songFacts: { capoFret: null, strummingPattern: null, chords: [] },
  confidence: 0.9,
  evidence: '',
  match: { songId, title, author: 'E2E', score: 1 },
});

test.describe('Lesson draft from a recording', { tag: ['@teacher', '@lessons'] }, () => {
  test.skip(!SHOW_LESSON_EXTRAS, 'The draft card is hidden with the lesson extras');
  test.use({ viewport: { width: 1440, height: 900 } });
  let studentId = '';
  let teacherId = '';
  let lessonId = '';
  let songId = '';

  test.beforeEach(async ({ page, loginAs }) => {
    const db = adminClient();
    ({ studentId, teacherId } = await seedOwnStudent(`Flow Draft Student ${Date.now()}`));
    songId = await insertRow(db, 'songs', { title: SONG, author: 'E2E', level: 'beginner' });
    lessonId = await insertRow(db, 'lessons', {
      teacher_id: teacherId,
      student_id: studentId,
      // No title: the draft's topic only fills an empty one.
      title: null,
      scheduled_at: new Date(Date.now() - 3_600_000).toISOString(),
      status: 'SCHEDULED',
    });
    await insertRow(db, 'lesson_transcripts', {
      lesson_id: lessonId,
      source: 'paste',
      body: 'Teacher: let us start with the chorus.',
      draft_status: 'ready',
      draft_generated_at: new Date().toISOString(),
      draft: {
        isGuitarLesson: true,
        lessonTitle: TOPIC,
        songs: [draftSong(SONG, songId, 'practiced'), draftSong(MENTIONED, null, 'mentioned')],
        assignment: {
          title: HOMEWORK,
          description: 'Ten minutes a day',
          checklist: ['Chorus at 60 bpm'],
          songTitles: [SONG],
          dailyTargetMinutes: 10,
          submissionType: 'self_report',
          isExplicit: true,
          confidence: 0.9,
          evidence: '',
        },
        skills: [],
        notes: { technique: ['Relaxed thumb'], theory: [], wentWell: [], needsWork: [], other: [] },
        teacherCommitments: [],
        profileHints: [],
        logistics: [],
        questions: [],
      },
    });
    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${lessonId}`);
  });

  test.afterEach(async () => {
    const db = adminClient();
    if (studentId) await db.from('assignments').delete().eq('student_id', studentId);
    await deleteOwnStudent(studentId);
    if (songId) await db.from('songs').delete().eq('id', songId);
  });

  test('approving writes the topic, notes, song and homework', async ({ page }) => {
    const review = page.getByTestId('transcript-draft-review').filter({ visible: true });
    await expect(review.getByRole('textbox', { name: 'Lesson topic' })).toHaveValue(TOPIC, {
      timeout: 15_000,
    });
    // A song that was only talked about waits for the teacher's own tick.
    const row = (title: string) => review.getByTestId('draft-song').filter({ hasText: title });
    await expect(row(SONG).getByRole('checkbox')).toBeChecked();
    await expect(row(MENTIONED).getByRole('checkbox')).not.toBeChecked();
    await review.getByRole('button', { name: 'Save to lesson' }).click();
    await expect(
      page.getByTestId('transcript-draft-applied').filter({ visible: true })
    ).toBeVisible({ timeout: 20_000 });

    const db = adminClient();
    const { data: lesson } = await db
      .from('lessons')
      .select('title, notes, status, lesson_songs(song_id, status)')
      .eq('id', lessonId)
      .single();
    expect(lesson?.title).toBe(TOPIC);
    expect(lesson?.notes).toContain('Relaxed thumb');
    expect(lesson?.status, 'the lesson is not marked done unless asked').toBe('SCHEDULED');
    expect(lesson?.lesson_songs).toEqual([{ song_id: songId, status: 'started' }]);
    const { data: homework } = await db
      .from('assignments')
      .select('title')
      .eq('student_id', studentId);
    expect(homework).toEqual([{ title: HOMEWORK }]);
  });

  test('dismissing leaves the lesson untouched', async ({ page }) => {
    const review = page.getByTestId('transcript-draft-review').filter({ visible: true });
    await review.getByRole('button', { name: 'Dismiss draft' }).click();
    const db = adminClient();
    await expect
      .poll(
        async () =>
          (
            await db
              .from('lesson_transcripts')
              .select('draft_status')
              .eq('lesson_id', lessonId)
              .single()
          ).data?.draft_status,
        { timeout: 15_000 }
      )
      .toBe('dismissed');
    const { data: lesson } = await db
      .from('lessons')
      .select('title, notes, lesson_songs(song_id)')
      .eq('id', lessonId)
      .single();
    expect(lesson?.title).toBeNull();
    expect(lesson?.notes ?? '').toBe('');
    expect(lesson?.lesson_songs).toEqual([]);
    const { data: homework } = await db
      .from('assignments')
      .select('id')
      .eq('student_id', studentId);
    expect(homework).toEqual([]);
  });
});
