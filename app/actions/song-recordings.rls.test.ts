/**
 * The teacher's recordings of a song through the real actions and loader, under
 * real sessions (`actAs`), and straight at the table (migration
 * 20261228210000): staff read all and add; the author or an admin removes; a
 * student reads the songs given to them and writes nothing.
 */
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedRow,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { listRecordingsOfSong } from '@/lib/services/song-recordings';

import { addSongRecording, deleteSongRecording } from './song-recordings';

const ID = 'dQw4w9WgXcQ';
const WATCH = `https://www.youtube.com/watch?v=${ID}`;
const SONGS = ['repertoire', 'lesson', 'library', 'deleted'] as const;

describeIfRls('song recordings on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let demoTeacher: SeededUser;
  const id = {} as Record<(typeof SONGS)[number], string>;

  const stored = async (songId: string) => {
    const { data, error } = await fx.service
      .from('song_recordings')
      .select('id, kind, url, created_by')
      .eq('song_id', songId)
      .order('created_at');
    if (error) throw new Error(error.message);
    return data;
  };
  const seed = async (songId: string, url = WATCH, kind = 'full') => {
    const row = { song_id: songId, kind, url, created_by: fx.teacherA.id };
    const { data, error } = await fx.service
      .from('song_recordings')
      .insert(row)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return data.id as string;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const who of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', who.id, { is_development: false });
    }
    admin = await createSignedInRlsUser(fx.service, 'admin', `recordings-${Date.now()}`);
    await updateRow(fx.service, 'profiles', admin.id, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `recordings-demo-${Date.now()}`);
    for (const song of SONGS) id[song] = await fx.seedSong(`recordings-${song}`);
    for (const song of ['repertoire', 'deleted'] as const) {
      const entry = { student_id: fx.studentA1.id, song_id: id[song], assigned_by: fx.teacherA.id };
      await seedRow(fx.service, 'student_repertoire', entry);
    }
    await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id: id.lesson });
    // The lesson also put it in the repertoire; here only the lesson should count.
    await fx.service.from('student_repertoire').delete().eq('song_id', id.lesson);
  }, 90_000);

  beforeEach(async () => {
    await fx.service.from('song_recordings').delete().in('song_id', Object.values(id));
  });

  afterAll(async () => {
    for (const user of [admin, demoTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx?.cleanup(); // the songs, and with them their recordings
  }, 60_000);

  it('a teacher adds a link: stored in one form, signed, and not twice', async () => {
    await actAs(fx.teacherA);
    const input = { songId: id.library, kind: 'slow', url: `https://youtu.be/${ID}?si=x` };
    expect(await addSongRecording(input)).toEqual({ recordingId: expect.any(String) });
    expect(await stored(id.library)).toEqual([
      expect.objectContaining({ kind: 'slow', url: WATCH, created_by: fx.teacherA.id }),
    ]);
    expect(await addSongRecording({ ...input, url: WATCH })).toEqual({ error: 'duplicate' });
    expect(await addSongRecording({ ...input, url: 'https://example.com/a' })).toEqual({
      error: 'invalid_link',
    });
    expect(await addSongRecording({ ...input, songId: 'x' })).toEqual({ error: 'failed' });
    expect(await stored(id.library)).toHaveLength(1);
  });

  it('refuses a link to a deleted song', async () => {
    await updateRow(fx.service, 'songs', id.deleted, { deleted_at: new Date().toISOString() });
    try {
      await actAs(fx.teacherA);
      const input = { songId: id.deleted, kind: 'full', url: WATCH };
      expect(await addSongRecording(input)).toEqual({ error: 'failed' });
      await seed(id.deleted);
      await actAs(fx.studentA1);
      expect(await listRecordingsOfSong(id.deleted)).toEqual([]);
    } finally {
      await updateRow(fx.service, 'songs', id.deleted, { deleted_at: null });
    }
  });

  it('students, demo accounts and visitors add and delete nothing', async () => {
    const recordingId = await seed(id.repertoire);
    const input = { songId: id.repertoire, kind: 'full', url: 'https://youtu.be/aaaaaaaaaaa' };
    for (const enter of [
      () => actAs(fx.studentA1),
      () => actAs(demoTeacher),
      () => actAsAnonymous(),
    ]) {
      await enter();
      expect(await addSongRecording(input)).toEqual({ error: 'forbidden' });
      expect(await deleteSongRecording(recordingId)).toEqual({ error: 'forbidden' });
    }
    expect(await stored(id.repertoire)).toHaveLength(1);
  });

  it('the author or an admin deletes, another teacher does not', async () => {
    const first = await seed(id.library);
    await actAs(fx.teacherB);
    expect(await deleteSongRecording(first)).toEqual({ error: 'forbidden' });
    await actAs(fx.teacherA);
    expect(await deleteSongRecording(first)).toEqual({ deleted: true });
    expect(await deleteSongRecording(first)).toEqual({ error: 'failed' });
    expect(await deleteSongRecording('x')).toEqual({ error: 'failed' });

    const second = await seed(id.library);
    await actAs(admin);
    expect(await deleteSongRecording(second)).toEqual({ deleted: true });
    expect(await stored(id.library)).toEqual([]);
  });

  it('lists the whole song first, to staff and to the student the song was given to', async () => {
    for (const song of ['repertoire', 'lesson', 'library'] as const) {
      await seed(id[song], 'https://vm.tiktok.com/ZMabc123', 'short');
      await seed(id[song], WATCH, 'full');
    }
    const kindsFor = async (song: (typeof SONGS)[number]) =>
      (await listRecordingsOfSong(id[song]))?.map(({ kind }) => kind);

    for (const staff of [fx.teacherA, fx.teacherB, admin]) {
      await actAs(staff);
      expect(await kindsFor('library')).toEqual(['full', 'short']);
    }
    await actAs(fx.studentA1);
    expect(await kindsFor('repertoire')).toEqual(['full', 'short']);
    expect(await kindsFor('lesson')).toEqual(['full', 'short']);
    expect(await kindsFor('library')).toEqual([]);
    await actAs(fx.studentB1);
    expect(await kindsFor('repertoire')).toEqual([]);
    expect(await kindsFor('lesson')).toEqual([]);
  });

  describe('at the table itself, without the action', () => {
    const row = () => ({ song_id: id.repertoire, kind: 'full', url: WATCH });

    it('refuses a student, a foreign signature, another site and an unknown kind', async () => {
      const add = async (who: { client: TwoTeacherFixture['service'] }, values: object) =>
        (await who.client.from('song_recordings').insert({ ...row(), ...values })).error?.code;

      expect(await add(fx.studentA1, {})).toBe('42501');
      expect(await add(fx.teacherB, { created_by: fx.teacherA.id })).toBe('42501');
      expect(await add(fx.teacherA, { url: 'https://example.com/watch?v=a' })).toBe('23514');
      expect(await add(fx.teacherA, { url: 'javascript:alert(1)' })).toBe('23514');
      expect(await add(fx.teacherA, { kind: 'live' })).toBe('23514');
      expect(await stored(id.repertoire)).toEqual([]);
    });

    it('shows a public demo teacher nothing and takes nothing from them', async () => {
      const email = `rls-demo-recordings-${Date.now()}@strummy.app`;
      const { data, error } = await fx.service.auth.admin.createUser({
        email,
        password: RLS_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: rlsUserMetadata(),
      });
      if (error) throw new Error(error.message);
      try {
        const { data: profile } = await fx.service
          .from('profiles')
          .update({ is_teacher: true, is_student: false, is_development: true })
          .eq('user_id', data.user.id)
          .select('id')
          .single();
        const client = await signInAs(email, RLS_TEST_PASSWORD);
        await seed(id.library);
        const read = await client.from('song_recordings').select('id').eq('song_id', id.library);
        expect(read).toMatchObject({ data: [], error: null });
        const added = await client
          .from('song_recordings')
          .insert({ ...row(), created_by: profile?.id });
        expect(added.error?.message).toBe('This action is not available on test accounts');
        expect(await stored(id.repertoire)).toEqual([]);
      } finally {
        await fx.service.auth.admin.deleteUser(data.user.id);
      }
    });

    it('nobody changes a row, and only the author or an admin removes it', async () => {
      const recordingId = await seed(id.repertoire);
      const own = fx.teacherA.client.from('song_recordings');
      expect((await own.update({ kind: 'slow' }).eq('id', recordingId)).error?.code).toBe('42501');
      for (const who of [fx.studentA1, fx.teacherB]) {
        await who.client.from('song_recordings').delete().eq('id', recordingId);
      }
      expect(await stored(id.repertoire)).toHaveLength(1);
      await fx.teacherA.client.from('song_recordings').delete().eq('id', recordingId);
      expect(await stored(id.repertoire)).toEqual([]);
    });
  });
});
