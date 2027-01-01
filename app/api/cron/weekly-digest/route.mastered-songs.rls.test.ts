/**
 * The songs a student mastered this week, in the weekly digest, on the real
 * database. The count was always 0: the query asked for a column `songs` does not
 * have, its error was ignored, and a stubbed client cannot notice either.
 */
import '@/tests/helpers/no-log-persist';

import { NextRequest } from 'next/server';

import { queueNotification } from '@/lib/services/notification-service';
import {
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { GET } from './route';

// The job runs for every student of the stack: only the call is read here, so no
// digest is queued for anyone.
jest.mock('@/lib/services/notification-service', () => ({
  queueNotification: jest.fn(async () => ({ success: true })),
}));

const TYPE = 'weekly_progress_digest';

describeIfRls('weekly digest: songs mastered this week', () => {
  const previousSecret = process.env.CRON_SECRET;
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    process.env.CRON_SECRET = 'rls-weekly-digest';
    fx = await seedTwoTeachers();
    const { error } = await fx.service
      .from('notification_preferences')
      .upsert(
        { profile_id: fx.studentA1.id, notification_type: TYPE, enabled: true },
        { onConflict: 'profile_id,notification_type' }
      );
    if (error) throw new Error(`seed preference failed: ${error.message}`);

    const attach = async (lessonId: string, song: string, status: string) =>
      seedRow(fx.service, 'lesson_songs', {
        lesson_id: lessonId,
        song_id: await fx.seedSong(song),
        status,
      });
    await attach(fx.lessonA.id, 'digest-mastered', 'mastered');
    await attach(fx.lessonA.id, 'digest-started', 'started');

    // Same student, but the lesson was deleted since.
    const deletedLesson = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      scheduled_at: new Date().toISOString(),
    });
    await attach(deletedLesson, 'digest-deleted-lesson', 'mastered');
    await updateRow(fx.service, 'lessons', deletedLesson, {
      deleted_at: new Date().toISOString(),
    });
  }, 60_000);

  afterAll(async () => {
    process.env.CRON_SECRET = previousSecret;
    // Lessons, their songs and the preference cascade with the accounts.
    await fx?.cleanup();
  });

  it('counts the mastered song, not the one only started or on a deleted lesson', async () => {
    actAsAnonymous();

    const response = await GET(
      new NextRequest('http://localhost:3000/api/cron/weekly-digest', {
        headers: { authorization: 'Bearer rls-weekly-digest' },
      })
    );

    expect(await response.json()).toMatchObject({ success: true, failed: 0 });
    const digest = jest
      .mocked(queueNotification)
      .mock.calls.map(([call]) => call)
      .find((call) => call.recipientUserId === fx.studentA1.id);
    expect(digest).toMatchObject({
      type: TYPE,
      templateData: {
        songsMastered: 1,
        highlights: expect.arrayContaining(['Mastered 1 new song']),
      },
    });
  });
});
