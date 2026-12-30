/**
 * Deleting songs on the real database: who may remove a row of the shared
 * library for good (`songs_delete_admin`), who may move one to the bin
 * (`soft_delete_song_with_cascade`) and what DELETE /api/song/bulk does.
 * And the import: `overwrite` reaches only the caller's own songs.
 *
 * Every refusal is checked by reading the row back with the service role.
 *
 * @see supabase/migrations/20261223220000_songs_delete_admin_only.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { DELETE, POST } from './route';

describeIfRls('songs — bin for staff, permanent delete for the admin', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const row = async (id: string) => {
    const { data } = await fx.service
      .from('songs')
      .select('id, deleted_at')
      .eq('id', id)
      .maybeSingle();
    return data as { id: string; deleted_at: string | null } | null;
  };
  const linkToLesson = async (lessonId: string, song: string) => {
    const { error } = await fx.service
      .from('lesson_songs')
      .insert({ lesson_id: lessonId, song_id: song });
    expect(error).toBeNull();
  };
  const bulkDelete = async (ids: string) =>
    readResponse(await DELETE(apiRequest(`/api/song/bulk?ids=${ids}`, { method: 'DELETE' })));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `song-del-${token}`);
    for (const user of [fx.teacherA, fx.studentA1, admin]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  describe('DELETE on the table (songs_delete_admin)', () => {
    it.each(['teacherA', 'teacherB', 'studentA1'] as const)(
      '%s deletes nothing: the song and its lesson link stay',
      async (who) => {
        const song = await fx.seedSong(`del-${who}-${token}`);
        await linkToLesson(fx.lessonA.id, song);

        const { data, error } = await fx[who].client.from('songs').delete().eq('id', song).select();

        expect(error).toBeNull();
        expect(data).toEqual([]);
        expect(await row(song)).toEqual({ id: song, deleted_at: null });
        const links = await fx.service.from('lesson_songs').select('id').eq('song_id', song);
        expect(links.data).toHaveLength(1);
      }
    );

    it('the admin removes the row', async () => {
      const song = await fx.seedSong(`del-admin-${token}`);

      const { data, error } = await admin.client.from('songs').delete().eq('id', song).select('id');

      expect(error).toBeNull();
      expect(data).toEqual([{ id: song }]);
      expect(await row(song)).toBeNull();
    });
  });

  describe('UPDATE of deleted_at on the table (songs_guard_deleted_at)', () => {
    it('refuses a teacher who sets deleted_at directly; other columns still save', async () => {
      const song = await fx.seedSong(`upd-teacher-${token}`);

      const binned = await fx.teacherA.client
        .from('songs')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', song);
      const edited = await fx.teacherA.client
        .from('songs')
        .update({ author: `edited-${token}` })
        .eq('id', song)
        .select('author');

      expect(binned.error?.code).toBe('42501');
      expect(await row(song)).toEqual({ id: song, deleted_at: null });
      expect(edited.data).toEqual([{ author: `edited-${token}` }]);
    });

    it('refuses a teacher who restores a binned song', async () => {
      const song = await fx.seedSong(`upd-restore-${token}`);
      await updateRow(fx.service, 'songs', song, { deleted_at: new Date().toISOString() });

      // songs_select_active hides a binned row from a teacher, so the update matches nothing.
      const { data } = await fx.teacherA.client
        .from('songs')
        .update({ deleted_at: null })
        .eq('id', song)
        .select('id');

      expect(data ?? []).toEqual([]);
      expect((await row(song))?.deleted_at).not.toBeNull();
    });

    it('lets the admin restore a binned song', async () => {
      const song = await fx.seedSong(`upd-admin-${token}`);
      await updateRow(fx.service, 'songs', song, { deleted_at: new Date().toISOString() });

      const { error } = await admin.client
        .from('songs')
        .update({ deleted_at: null })
        .eq('id', song);

      expect(error).toBeNull();
      expect(await row(song)).toEqual({ id: song, deleted_at: null });
    });
  });

  describe('soft_delete_song_with_cascade', () => {
    const softDelete = (user: SeededUser, song: string) =>
      user.client.rpc('soft_delete_song_with_cascade', { song_uuid: song, user_uuid: user.userId });

    it('a teacher moves a free song to the bin; the row stays', async () => {
      const song = await fx.seedSong(`soft-teacher-${token}`);

      const { data, error } = await softDelete(fx.teacherA, song);

      expect(error).toBeNull();
      expect((data as { success: boolean }).success).toBe(true);
      expect((await row(song))?.deleted_at).not.toBeNull();
    });

    it('refuses a song that a scheduled lesson uses', async () => {
      const song = await fx.seedSong(`soft-active-${token}`);
      await linkToLesson(fx.lessonB.id, song);

      const { data } = await softDelete(fx.teacherA, song);

      expect((data as { success: boolean }).success).toBe(false);
      expect(await row(song)).toEqual({ id: song, deleted_at: null });
    });

    it('refuses a student', async () => {
      const song = await fx.seedSong(`soft-student-${token}`);

      const { error } = await softDelete(fx.studentA1, song);

      expect(error?.code).toBe('42501');
      expect(await row(song)).toEqual({ id: song, deleted_at: null });
    });
  });

  describe('DELETE /api/song/bulk', () => {
    it('refuses an anonymous caller, a student and a teacher', async () => {
      const song = await fx.seedSong(`bulk-refused-${token}`);

      actAsAnonymous();
      expect((await bulkDelete(song)).status).toBe(401);
      await actAs(fx.studentA1);
      expect((await bulkDelete(song)).status).toBe(403);
      await actAs(fx.teacherA);
      expect((await bulkDelete(song)).status).toBe(403);

      expect(await row(song)).toEqual({ id: song, deleted_at: null });
    });

    it('refuses ids that are not uuids', async () => {
      await actAs(admin);
      expect((await bulkDelete('not-an-id')).status).toBe(400);
    });

    it('bins free songs, keeps the one in a scheduled lesson and counts what it did', async () => {
      const free = await fx.seedSong(`bulk-free-${token}`);
      const inLesson = await fx.seedSong(`bulk-lesson-${token}`);
      await linkToLesson(fx.lessonA.id, inLesson);

      await actAs(admin);
      const { status, json } = await bulkDelete(`${free},${inLesson}`);

      expect(status).toBe(200);
      expect(json).toEqual({
        success: false,
        deleted_count: 1,
        refused: [{ id: inLesson, reason: 'in_active_lesson' }],
      });
      expect((await row(free))?.deleted_at).not.toBeNull();
      expect(await row(inLesson)).toEqual({ id: inLesson, deleted_at: null });
    });
  });

  it("the import overwrites the caller's own song and refuses another teacher's", async () => {
    const mine = await fx.seedSong(`import-mine-${token}`);
    const theirs = await fx.seedSong(`import-theirs-${token}`, fx.teacherB.id);
    const titleOf = async (id: string) =>
      (await fx.service.from('songs').select('title').eq('id', id).single()).data!.title as string;
    const songs = await Promise.all(
      [mine, theirs].map(async (id) => ({
        title: await titleOf(id),
        author: 'Import',
        level: 'beginner',
        key: 'C',
      }))
    );
    await actAs(fx.teacherA);
    const body = { songs, overwrite: true };
    const { json } = await readResponse(await POST(apiRequest('/api/song/bulk', { body })));

    expect(json.results).toEqual([
      expect.objectContaining({ title: songs[0].title, status: 'updated' }),
      {
        title: songs[1].title,
        status: 'error',
        error: 'Only the teacher who added the song or an admin can change it',
      },
    ]);
    const { data } = await fx.service.from('songs').select('author').eq('id', theirs).single();
    expect(data?.author).not.toBe('Import');
  });
});
