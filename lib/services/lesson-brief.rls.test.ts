/**
 * The pre-lesson brief against the real dev database (#2692): what a teacher
 * gets about their own student, and that another teacher gets nothing.
 * Runs on the service role, like the API-key route does.
 */

import { getLessonBrief } from './lesson-brief';
import type { Admin } from './lesson-transcript-matching';
import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../testing/rls';

const NOTE = 'Brief RLS: barre F needs a lighter thumb';

describeIfRls('getLessonBrief (real database)', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  const at = new Date(Date.now() + 60 * 60_000).toISOString();

  const seed = async (table: string, row: Record<string, unknown>) => {
    const { error } = await fx.service.from(table).insert(row);
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('brief');
    const { teacherA, studentA1, lessonA } = fx;
    await seed('lesson_songs', { lesson_id: lessonA.id, song_id: songId, status: 'slow_tempo' });
    await seed('assignments', {
      teacher_id: teacherA.id,
      student_id: studentA1.id,
      lesson_id: lessonA.id,
      song_id: songId,
      title: 'Brief RLS: refrain at 70%',
    });
    await seed('practice_sessions', {
      student_id: studentA1.id,
      song_id: songId,
      duration_minutes: 20,
      bpm_practiced: 72,
    });
    await seed('student_song_progress', {
      student_id: studentA1.id,
      song_id: songId,
      lesson_id: lessonA.id,
      part_label: 'refren',
      tempo_percent: 70,
      marked_by: teacherA.id,
    });
    const { error } = await fx.service
      .from('profiles')
      .update({ notes: NOTE })
      .eq('id', studentA1.id);
    if (error) throw new Error(`seed note failed: ${error.message}`);
  }, 30_000);

  // Every row above hangs off the fixture's users or song and goes with them.
  afterAll(async () => {
    await fx?.cleanup();
  });

  const briefFor = (teacherProfileId: string, email: string) =>
    getLessonBrief(fx.service as unknown as Admin, {
      studentEmail: email,
      at,
      teacherProfileId,
      isAdmin: false,
    });

  it('gives the teacher the previous lesson, assignment, practice, tempo and note', async () => {
    const brief = await briefFor(fx.teacherA.id, fx.studentA1.email);
    if ('error' in brief) throw new Error(`unexpected ${brief.error}`);
    expect(brief.student.id).toBe(fx.studentA1.id);
    expect(brief.previous_lesson?.id).toBe(fx.lessonA.id);
    expect(brief.previous_lesson?.songs).toEqual([
      expect.objectContaining({ status: 'slow_tempo' }),
    ]);
    expect(brief.open_assignments.map((row) => row.title)).toEqual(['Brief RLS: refrain at 70%']);
    expect(brief.practice).toMatchObject({ sessions: 1, minutes: 20 });
    expect(brief.practice.songs[0]).toMatchObject({ minutes: 20, max_bpm: 72 });
    expect(brief.song_progress).toEqual([
      expect.objectContaining({ part_label: 'refren', tempo_percent: 70 }),
    ]);
    expect(brief.private_notes).toBe(NOTE);
  });

  it('shows the message after the previous lesson while it is still a draft', async () => {
    const text = 'Brief RLS: szkic po lekcji';
    await seed('lesson_summary_drafts', { lesson_id: fx.lessonA.id, body: text });
    const brief = await briefFor(fx.teacherA.id, fx.studentA1.email);
    if ('error' in brief) throw new Error(`unexpected ${brief.error}`);
    expect(brief.previous_lesson?.summary).toBe(text);
  });

  it('refuses another teacher’s student', async () => {
    expect(await briefFor(fx.teacherB.id, fx.studentA1.email)).toEqual({
      error: 'not_your_student',
    });
  });

  it('does not know an email that matches nobody', async () => {
    expect(await briefFor(fx.teacherA.id, 'nobody-brief-rls@example.invalid')).toEqual({
      error: 'student_not_found',
    });
  });
});
