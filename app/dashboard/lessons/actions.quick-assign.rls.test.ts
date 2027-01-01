/**
 * "Assign this song as homework" from a lesson — the real server action under
 * a real teacher session, writing to the dev stack. Checks what the student
 * actually receives: the song attached, a title in their language, one
 * assignment per song and lesson, and the "new homework" notification.
 *
 * @see app/dashboard/lessons/actions.ts (quickAssignSongFromLesson)
 */
import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { bulkAssignSongsFromLesson, quickAssignSongFromLesson } from './actions';

const MESSAGES = { en: enMessages.Lessons, pl: plMessages.Lessons };

// next-intl reads the request's locale from Next's request context, which a
// Jest run does not have: the teacher's own language is English here.
jest.mock('next-intl/server', () => ({
  getLocale: async () => 'en',
  getTranslations:
    async ({ locale }: { locale: 'en' | 'pl' }) =>
    (key: 'quickAssignHomeworkTitle', params: { song: string }) =>
      MESSAGES[locale][key].replace('{song}', params.song),
}));

describeIfRls('quickAssignSongFromLesson on the real database', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  const created: string[] = [];
  const shadow = { profileId: '', lessonId: '' };

  const assignment = async (id: string) => {
    const { data } = await fx.service
      .from('assignments')
      .select('title, song_id, lesson_id, student_id, teacher_id, due_date')
      .eq('id', id)
      .single();
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard
    // blocks; a real teacher in turn does not see a demo student's profile.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong('quick-assign');
    // A teacher-made student who has not signed in yet: no account, so the
    // locale column holds only its default. Saved as Polish to prove it is ignored.
    shadow.profileId = await seedRow(fx.service, 'profiles', {
      full_name: 'RLS quick-assign shadow',
      is_shadow: true,
      is_student: true,
      is_development: false,
      locale: 'pl',
    });
    shadow.lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: shadow.profileId,
      title: 'RLS quick-assign shadow lesson',
      scheduled_at: new Date().toISOString(),
    });
  }, 60_000);

  afterEach(async () => {
    if (created.length === 0) return;
    await fx.service.from('notification_queue').delete().in('entity_id', created);
    await fx.service.from('assignments').delete().in('id', created);
    created.length = 0;
  });

  afterAll(async () => {
    if (shadow.lessonId) await fx.service.from('lessons').delete().eq('id', shadow.lessonId);
    if (shadow.profileId) await fx.service.from('profiles').delete().eq('id', shadow.profileId);
    await fx?.cleanup();
  });

  const assign = async (lessonId = fx.lessonA.id, studentId = fx.studentA1.id) => {
    await actAs(fx.teacherA);
    const result = await quickAssignSongFromLesson(lessonId, songId, 'Wonderwall', studentId);
    if ('success' in result) created.push(result.assignmentId);
    return result;
  };

  it('attaches the song, titles it in the student’s language and tells the student', async () => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { locale: 'pl' });
    const result = await assign();
    if (!('success' in result)) throw new Error(JSON.stringify(result));

    expect(await assignment(result.assignmentId)).toMatchObject({
      title: 'Ćwicz: Wonderwall',
      song_id: songId,
      lesson_id: fx.lessonA.id,
      student_id: fx.studentA1.id,
      teacher_id: fx.teacherA.id,
    });
    const { data: queued } = await fx.service
      .from('notification_queue')
      .select('notification_type, recipient_profile_id, template_data')
      .eq('entity_id', result.assignmentId);
    expect(queued).toEqual([
      {
        notification_type: 'assignment_created',
        recipient_profile_id: fx.studentA1.id,
        template_data: expect.objectContaining({
          assignmentTitle: 'Ćwicz: Wonderwall',
          teacherName: expect.stringContaining('RLS teacher a'),
        }),
      },
    ]);
  });

  it('does not create a second assignment for the same song and lesson', async () => {
    const first = await assign();
    expect(first).toMatchObject({ success: true });
    await expect(assign()).resolves.toEqual({ alreadyExists: true });

    const { count } = await fx.service
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('lesson_id', fx.lessonA.id)
      .eq('song_id', songId)
      .is('deleted_at', null);
    expect(count).toBe(1);
  });

  it('answers a refused write with a fixed text, not the database’s message', async () => {
    await actAs(fx.teacherA);
    await expect(
      quickAssignSongFromLesson(
        fx.lessonA.id,
        '00000000-0000-4000-8000-000000000000',
        'No such song',
        fx.studentA1.id
      )
    ).resolves.toEqual({ error: 'Failed to assign the song' });
  });

  it('counts new homework, repeated homework and failures apart for several songs', async () => {
    const already = await assign();
    expect(already).toMatchObject({ success: true });
    const other = await fx.seedSong('quick-assign-other');

    const counts = await bulkAssignSongsFromLesson(
      fx.lessonA.id,
      [
        { id: songId, title: 'Wonderwall' },
        { id: other, title: 'Yellow' },
        { id: '00000000-0000-4000-8000-000000000000', title: 'No such song' },
      ],
      fx.studentA1.id
    );

    const { data: homework } = await fx.service
      .from('assignments')
      .select('id, song_id')
      .eq('lesson_id', fx.lessonA.id);
    created.push(...(homework ?? []).map((row) => row.id).filter((id) => !created.includes(id)));
    expect(counts).toEqual({ created: 1, skipped: 1, failed: 1 });
    expect(homework?.map((row) => row.song_id).sort()).toEqual([songId, other].sort());
  });

  it('uses the teacher’s language for a student who never signed in', async () => {
    const result = await assign(shadow.lessonId, shadow.profileId);
    if (!('success' in result)) throw new Error(JSON.stringify(result));
    expect(await assignment(result.assignmentId)).toMatchObject({ title: 'Practice: Wonderwall' });
  });
});
