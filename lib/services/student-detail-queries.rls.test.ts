/**
 * The student page (/dashboard/users/[id]) as another teacher would load it:
 * the same query functions the page calls, under a real session (`actAs`), on
 * the dev stack.
 *
 * Every function here reads with the caller's cookie client, so the RLS of
 * #1197, #1239, #1259 and #1269 is what keeps teacher A's student out of
 * teacher B's page. The per-table suites prove each policy; this one proves
 * the page's own reads end up empty for the wrong teacher and the wrong
 * student — and full for the right teacher, so the empties mean something.
 *
 * Not asserted here: the profile row itself and its parent. Who reads those
 * (`profiles_select_staff`) is in profiles-staff-read.rls.test.ts.
 *
 * @see app/dashboard/users/[id]/page.tsx
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { getStudentSkills } from '@/lib/services/student-skills-queries';
import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getStudentFeatures } from './student-feature-access';
import {
  getStudentCompletedLessonCount,
  getStudentPreferences,
  getStudentRecentLessons,
  getStudentRepertoire,
} from './student-detail-queries';
import {
  getStudentNextLesson,
  getStudentPracticeHistory,
  getStudentPracticeSessions,
} from './student-health-queries';

describeIfRls('student page reads — own teacher only, on the real database', () => {
  let fx: TwoTeacherFixture;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const goal = `RLS goal ${token}`;

  /** What the page would show about student A1 to whoever is signed in. */
  const pageOfA1 = async () => {
    const id = fx.studentA1.id;
    const [repertoire, lessons, completed, preferences, sessions, history, next, skills, features] =
      await Promise.all([
        getStudentRepertoire(id),
        getStudentRecentLessons(id),
        getStudentCompletedLessonCount(id),
        getStudentPreferences(id),
        getStudentPracticeSessions(id, 30),
        getStudentPracticeHistory(id, 14),
        getStudentNextLesson(id),
        getStudentSkills(id),
        getStudentFeatures(id),
      ]);
    return {
      repertoire: repertoire.length,
      lessons: lessons.length,
      completed,
      goals: preferences?.goals ?? [],
      sessions: sessions.length,
      practiceMinutes: history.reduce((sum, day) => sum + day.minutes, 0),
      hasNextLesson: next !== null,
      skills: skills.length,
      features,
    };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const a1 = fx.studentA1.id;
    const songId = await fx.seedSong(`student-page ${token}`);
    const { data: skill } = await fx.service.from('skills').select('id').limit(1).single();
    if (!skill) throw new Error('the skills catalog is empty');

    await seedRow(fx.service, 'student_repertoire', { student_id: a1, song_id: songId });
    await seedRow(fx.service, 'practice_sessions', { student_id: a1, duration_minutes: 25 });
    await seedRow(fx.service, 'student_skills', {
      student_id: a1,
      skill_id: (skill as { id: string }).id,
      status: 'developing',
    });
    // Neither table has an `id` column for seedRow to return.
    const feature = await fx.service
      .from('student_feature_access')
      .insert({ student_id: a1, feature_key: 'chord-map' });
    if (feature.error) throw new Error(`seed feature access failed: ${feature.error.message}`);
    const { error } = await fx.service
      .from('user_preferences')
      .upsert({ profile_id: a1, goals: [goal] }, { onConflict: 'profile_id' });
    if (error) throw new Error(`seed user_preferences failed: ${error.message}`);
    await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: a1,
      title: `RLS next lesson ${token}`,
      scheduled_at: '2031-05-06T15:00:00.000Z',
    });
    await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: a1,
      title: `RLS done lesson ${token}`,
      scheduled_at: '2026-01-06T15:00:00.000Z',
      status: 'COMPLETED',
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Every row above hangs off student A1 or teacher A; their deletion takes it along.
    await fx.service.from('user_preferences').delete().eq('profile_id', fx.studentA1.id);
    await fx.cleanup();
  });

  it('teacher A sees all of it — the seeds are real', async () => {
    await actAs(fx.teacherA);
    expect(await pageOfA1()).toEqual({
      repertoire: 1,
      lessons: 3,
      completed: 1,
      goals: [goal],
      sessions: 1,
      practiceMinutes: 25,
      hasNextLesson: true,
      skills: 1,
      features: ['chord-map'],
    });
  });

  const nothing = {
    repertoire: 0,
    lessons: 0,
    completed: 0,
    goals: [],
    sessions: 0,
    practiceMinutes: 0,
    hasNextLesson: false,
    skills: 0,
    features: [],
  };

  it("teacher B opening student A1's page gets none of their lessons, practice, repertoire, goals, skills or features", async () => {
    await actAs(fx.teacherB);
    expect(await pageOfA1()).toEqual(nothing);
  });

  it("student B1 gets none of student A1's data either", async () => {
    await actAs(fx.studentB1);
    expect(await pageOfA1()).toEqual(nothing);
  });

  it('a song deleted from the library leaves the page, instead of staying as "Untitled"', async () => {
    const songId = await fx.seedSong(`deleted ${token}`);
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentA1.id,
      song_id: songId,
    });
    await actAs(fx.teacherA);
    const songIds = async () =>
      (await getStudentRepertoire(fx.studentA1.id)).map((row) => row.songId);
    expect(await songIds()).toEqual(expect.arrayContaining([songId]));

    const { data } = await fx.service.rpc('soft_delete_song_with_cascade', {
      song_uuid: songId,
      user_uuid: fx.teacherA.userId,
    });
    expect(data).toMatchObject({ success: true });
    const left = await songIds();
    expect(left).toHaveLength(1);
    expect(left).not.toContain(songId);
  });

  it('after teacher A ends the collaboration, their side-table reads stop too', async () => {
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .is('ended_at', null);
    expect(error).toBeNull();

    await actAs(fx.teacherA);
    const page = await pageOfA1();
    expect(page).toMatchObject({
      repertoire: 0,
      goals: [],
      sessions: 0,
      practiceMinutes: 0,
      skills: 0,
      features: [],
    });
  });
});
