/**
 * RLS acceptance tests for `song_week_projects` (#2667): an admin keeps only their own projects, one open at a
 * time and one per week; another admin, a teacher and a student see and change nothing.
 */

import {
  describeIfRls,
  createServiceClient,
  createSignedInRlsUser,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('song_week_projects RLS — the owning admin only', () => {
  let fx: TwoTeacherFixture;
  let owner: SeededUser;
  let otherAdmin: SeededUser;
  let songId: string;
  let projectId: string;
  const service = createServiceClient();
  const table = 'song_week_projects';

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `week-${Date.now()}`;
    owner = await createSignedInRlsUser(service, 'admin', `${tag}-a`);
    otherAdmin = await createSignedInRlsUser(service, 'admin', `${tag}-b`);
    songId = await fx.seedSong('song-week');
  }, 30_000);

  afterAll(async () => {
    // profiles and songs → song_week_projects cascade.
    for (const user of [owner, otherAdmin]) {
      if (user) await service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup();
  });

  it('an admin starts a project that is theirs by default', async () => {
    const saved = await owner.client
      .from(table)
      .insert({ song_id: songId, week_start: '2026-11-30' })
      .select('id, owner_id')
      .single();
    expect(saved.error).toBeNull();
    expect(saved.data?.owner_id).toBe(owner.id);
    projectId = saved.data?.id ?? '';
  });

  it('refuses a second open project, a second one in the same week and a non-Monday', async () => {
    const secondOpen = await owner.client
      .from(table)
      .insert({ song_id: songId, week_start: '2026-12-07' });
    expect(secondOpen.error?.code).toBe('23505');

    const sameWeek = await owner.client
      .from(table)
      .insert({
        song_id: songId,
        week_start: '2026-11-30',
        completed_at: new Date().toISOString(),
      });
    expect(sameWeek.error?.code).toBe('23505');

    const tuesday = await owner.client
      .from(table)
      .insert({
        song_id: songId,
        week_start: '2026-12-08',
        completed_at: new Date().toISOString(),
      });
    expect(tuesday.error?.code).toBe('23514');
  });

  it('another admin, a teacher and a student see nothing and change nothing', async () => {
    for (const user of [otherAdmin, fx.teacherA, fx.studentA1]) {
      const read = await user.client.from(table).select('id').eq('id', projectId);
      expect(read.data ?? []).toEqual([]);

      const insert = await user.client
        .from(table)
        .insert({ song_id: songId, week_start: '2026-12-14', owner_id: owner.id });
      expect(insert.error).not.toBeNull();

      const remove = await user.client.from(table).delete().eq('id', projectId).select('id');
      expect(remove.data ?? []).toEqual([]);
    }
  });

  it('the owner finishes and then deletes the project', async () => {
    const done = await owner.client
      .from(table)
      .update({ completed_at: new Date().toISOString() })
      .eq('id', projectId)
      .select('id');
    expect(done.data).toEqual([{ id: projectId }]);

    const removed = await owner.client.from(table).delete().eq('id', projectId).select('id');
    expect(removed.data).toEqual([{ id: projectId }]);
  });
});
