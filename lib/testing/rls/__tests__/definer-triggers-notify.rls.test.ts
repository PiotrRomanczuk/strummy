/**
 * The four lesson and song notification triggers keep firing after their
 * definition took over the search_path and EXECUTE was taken from public, anon
 * and authenticated (migration `20261208090200_definer_notify_triggers_search_path.sql`).
 *
 * A signed-in teacher changes its own lesson through its own session; each
 * trigger's notification is read back with the service client:
 *   - reschedule → tr_notify_lesson_rescheduled (in_app_notifications),
 *   - status CANCELLED → tr_notify_lesson_cancelled (in_app_notifications),
 *   - status COMPLETED → tr_notify_lesson_completed (notification_queue),
 *   - lesson song status 'mastered' → tr_notify_song_mastery (in_app_notifications);
 *     until `20261223110000_song_mastery_notification_author.sql` its body read
 *     songs.artist, a column that does not exist, and the update itself failed.
 * Notifications go to the student and cascade away with its profile.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('notification triggers fire for a signed-in teacher', () => {
  let fx: TwoTeacherFixture;

  const inApp = async (type: string): Promise<number> => {
    const { count, error } = await fx.service
      .from('in_app_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', fx.studentA1.id)
      .eq('notification_type', type);
    if (error) throw new Error(`in_app_notifications read failed: ${error.message}`);
    return count ?? 0;
  };

  const updateLesson = async (changes: Record<string, unknown>) => {
    const { error } = await fx.teacherA.client
      .from('lessons')
      .update(changes)
      .eq('id', fx.lessonA.id);
    expect(error).toBeNull();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('marks a lesson song mastered and tells the student which song', async () => {
    const songId = await fx.seedSong('mastery');
    const added = await fx.teacherA.client
      .from('lesson_songs')
      .insert({ lesson_id: fx.lessonA.id, song_id: songId })
      .select('id')
      .single();
    expect(added.error).toBeNull();

    const marked = await fx.teacherA.client
      .from('lesson_songs')
      .update({ status: 'mastered' })
      .eq('id', added.data!.id)
      .select('status')
      .single();
    expect(marked.error).toBeNull();
    expect(marked.data?.status).toBe('mastered');

    const { data: song } = await fx.service
      .from('songs')
      .select('title, author')
      .eq('id', songId)
      .single();
    const { data: notes, error } = await fx.service
      .from('in_app_notifications')
      .select('body')
      .eq('profile_id', fx.studentA1.id)
      .eq('notification_type', 'song_mastery_achievement');
    expect(error).toBeNull();
    expect(notes).toHaveLength(1);
    expect(notes![0].body).toContain(`"${song!.title}" by ${song!.author ?? 'Unknown Artist'}`);
  });

  it('notifies the student of a reschedule', async () => {
    await updateLesson({ scheduled_at: '2030-06-01T10:00:00Z' });
    expect(await inApp('lesson_rescheduled')).toBe(1);
  });

  it('notifies the student of a cancellation', async () => {
    await updateLesson({ status: 'CANCELLED' });
    expect(await inApp('lesson_cancelled')).toBe(1);
  });

  it('queues a recap when the lesson is completed', async () => {
    await updateLesson({ status: 'COMPLETED' });
    const { count, error } = await fx.service
      .from('notification_queue')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_profile_id', fx.studentA1.id)
      .eq('notification_type', 'lesson_recap');
    expect(error).toBeNull();
    expect(count).toBe(1);
  });
});
