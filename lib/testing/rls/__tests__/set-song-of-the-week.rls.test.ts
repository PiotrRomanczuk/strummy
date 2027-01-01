/**
 * RLS acceptance tests for `set_song_of_the_week` (#2671): an admin swaps the pick in one transaction; a failed
 * insert or a non-admin caller leaves the previous pick active.
 */

import {
  describeIfRls,
  createServiceClient,
  createSignedInRlsUser,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('set_song_of_the_week — atomic, admin only', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  let previousActive: string[] = [];
  const service = createServiceClient();

  const activeSongIds = async () => {
    const { data } = await service.from('song_of_the_week').select('song_id').eq('is_active', true);
    return (data ?? []).map((row) => row.song_id);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(service, 'admin', `sotw-${Date.now()}`);
    songId = await fx.seedSong('sotw');
    // The dev stack is shared: remember the real pick and give it back afterwards.
    const { data } = await service.from('song_of_the_week').select('id').eq('is_active', true);
    previousActive = (data ?? []).map((row) => row.id);
  }, 30_000);

  afterAll(async () => {
    await service.from('song_of_the_week').delete().eq('song_id', songId);
    if (previousActive.length > 0) {
      await service.from('song_of_the_week').update({ is_active: true }).in('id', previousActive);
    }
    if (admin) await service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('an admin sets the pick', async () => {
    const result = await admin.client.rpc('set_song_of_the_week', { p_song_id: songId });
    expect(result.error).toBeNull();
    expect(await activeSongIds()).toEqual([songId]);
  });

  it('a failed insert keeps the previous pick', async () => {
    const result = await admin.client.rpc('set_song_of_the_week', {
      p_song_id: '00000000-0000-4000-8000-000000000000',
    });
    expect(result.error).not.toBeNull();
    expect(await activeSongIds()).toEqual([songId]);
  });

  it('a teacher and a student change nothing', async () => {
    for (const user of [fx.teacherA, fx.studentA1]) {
      const result = await user.client.rpc('set_song_of_the_week', { p_song_id: songId });
      expect(result.error).not.toBeNull();
      expect(await activeSongIds()).toEqual([songId]);
    }
  });
});
