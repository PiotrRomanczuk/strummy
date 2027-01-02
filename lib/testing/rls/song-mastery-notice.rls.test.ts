/**
 * "Song mastered" in the app: who is told
 * (`20261231232010_song_mastery_notice_preference.sql`). The text of the notice
 * is covered in `__tests__/definer-triggers-notify.rls.test.ts`.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */
import {
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const TYPE = 'song_mastery_achievement';

describeIfRls('song mastery notice', () => {
  let fx: TwoTeacherFixture;

  /** The teacher marks a new lesson song mastered; the notices written about it. */
  async function master(label: string): Promise<string[]> {
    const songId = await fx.seedSong(label);
    const id = await seedRow(fx.service, 'lesson_songs', {
      lesson_id: fx.lessonA.id,
      song_id: songId,
    });
    const marked = await fx.teacherA.client
      .from('lesson_songs')
      .update({ status: 'mastered' })
      .eq('id', id)
      .select('status');
    expect(marked).toMatchObject({ error: null, data: [{ status: 'mastered' }] });

    const { data, error } = await fx.service
      .from('in_app_notifications')
      .select('profile_id')
      .eq('notification_type', TYPE)
      .eq('entity_id', id);
    if (error) throw new Error(`in_app_notifications: ${error.message}`);
    return data.map((notice) => notice.profile_id as string);
  }

  /** The student's own switch; null removes the row. */
  async function setSwitch(enabled: boolean | null) {
    const own = { profile_id: fx.studentA1.id, notification_type: TYPE };
    const table = fx.service.from('notification_preferences');
    const { error } =
      enabled === null
        ? await table.delete().match(own)
        : await table.upsert({ ...own, enabled }, { onConflict: 'profile_id,notification_type' });
    if (error) throw new Error(`preference: ${error.message}`);
  }

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each<[string, boolean | null, boolean]>([
    ['on', true, true],
    ['off', false, false],
    ['without a row', null, true],
  ])('with the switch %s', async (label, enabled, isTold) => {
    await setSwitch(enabled);
    expect(await master(`switch ${label}`)).toEqual(isTold ? [fx.studentA1.id] : []);
  });

  it.each([
    ['deactivated', { is_active: false }],
    ['deleted', { deleted_at: '2026-12-31T10:00:00Z' }],
  ])('an account that is %s gets none, and the song is still mastered', async (state, values) => {
    await setSwitch(true);
    await updateRow(fx.service, 'profiles', fx.studentA1.id, values);
    try {
      expect(await master(state)).toEqual([]);
    } finally {
      const open = { is_active: true, deleted_at: null };
      await updateRow(fx.service, 'profiles', fx.studentA1.id, open);
    }
  });
});
