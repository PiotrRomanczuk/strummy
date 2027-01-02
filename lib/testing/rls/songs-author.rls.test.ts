/**
 * Who changes a song (migration 20261230160000): the teacher who added it, or an
 * admin. Every teacher reads the whole library; a song without an author is the
 * admin's; a student adds, changes and deletes none. Straight at the tables, then through the edit and duplicate actions.
 * The API is in app/api/song and app/api/external/songs, the bin in
 * song-soft-delete.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { updateSongAction } from '@/app/actions/song-edit';
import { duplicateSongAction } from '@/app/actions/songs';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';
import { cleanUpAll } from './clean-up';

// A finished edit redirects; the real function throws outside a request.
jest.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT ${path}`);
  },
}));

describeIfRls('songs belong to the teacher who added them', () => {
  const token = `author-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songOfA: string;
  let nobodys: string;

  const stored = async (id: string) =>
    (await fx.service.from('songs').select('title, tempo, created_by').eq('id', id).single()).data;
  const setTempo = (user: SeededUser, id: string, tempo: number) =>
    user.client.from('songs').update({ tempo }).eq('id', id).select('id');

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Not demo accounts: what refuses below is the policy, not the guard of the demo accounts.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createSignedInRlsUser(fx.service, 'admin', token, { is_development: false });
    songOfA = await fx.seedSong(`${token} a`);
    nobodys = await fx.seedSong(`${token} nobody`, null);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin], async () => {
      const { error } = await fx.service.from('songs').delete().like('title', `%${token}%`);
      if (error) throw new Error(`songs: ${error.message}`);
    });
  }, 60_000);

  it('every teacher reads every song', async () => {
    for (const teacher of [fx.teacherA, fx.teacherB]) {
      const { data } = await teacher.client.from('songs').select('id').in('id', [songOfA, nobodys]);
      expect(data).toHaveLength(2);
    }
  });

  it('the author and an admin change it; another teacher changes nothing', async () => {
    expect((await setTempo(fx.teacherA, songOfA, 101)).data).toHaveLength(1);
    expect((await setTempo(fx.teacherB, songOfA, 102)).data).toEqual([]);
    expect((await stored(songOfA))?.tempo).toBe(101);
    expect((await setTempo(admin, songOfA, 103)).data).toHaveLength(1);
  });

  it.each([
    ["the teacher's own student", 'studentA1'],
    ["another teacher's student", 'studentB1'],
  ] as const)('%s adds, changes and deletes no song', async (_who, key) => {
    const student = fx[key];
    const song = await fx.seedSong(`${token} ${key}`);
    const whole = async () =>
      (await fx.service.from('songs').select('*').eq('id', song).single()).data;
    const before = await whole();
    const added = rlsSongTitle(`${token} by ${key}`);

    for (const created_by of [student.id, fx.teacherA.id, null]) {
      const { error } = await student.client.from('songs').insert({ title: added, created_by });
      expect(error?.code).toBe('42501');
    }
    const changed = await setTempo(student, song, 55);
    const deleted = await student.client.from('songs').delete().eq('id', song).select('id');

    expect([changed.data, deleted.data]).toEqual([[], []]);
    expect(before).toMatchObject({ id: song, created_by: fx.teacherA.id });
    expect(await whole()).toEqual(before);
    const made = await fx.service.from('songs').select('id').eq('title', added);
    expect(made.data).toEqual([]);

    // The same row and the same requests, from the people who may.
    expect((await setTempo(fx.teacherA, song, 56)).data).toHaveLength(1);
    const byAdmin = await admin.client.from('songs').delete().eq('id', song).select('id');
    expect(byAdmin.data).toEqual([{ id: song }]);
  });

  it("a song without an author is the admin's", async () => {
    expect((await setTempo(fx.teacherA, nobodys, 90)).data).toEqual([]);
    expect((await setTempo(admin, nobodys, 91)).data).toHaveLength(1);
  });

  it('a new song is signed by its teacher, and nobody signs for someone else', async () => {
    const insert = (values: Record<string, unknown>) =>
      fx.teacherB.client
        .from('songs')
        .insert({ title: rlsSongTitle(`${token} new`), ...values })
        .select('id, created_by');
    expect((await insert({})).data).toEqual([
      { id: expect.any(String), created_by: fx.teacherB.id },
    ]);
    for (const created_by of [fx.teacherA.id, null]) {
      expect((await insert({ created_by })).error?.code).toBe('42501');
    }
  });

  it('a teacher does not give a song away or take one over', async () => {
    const give = await fx.teacherA.client
      .from('songs')
      .update({ created_by: fx.teacherB.id })
      .eq('id', songOfA);
    expect(give.error?.code).toBe('42501');
    await fx.teacherB.client.from('songs').update({ created_by: fx.teacherB.id }).eq('id', songOfA);
    expect((await stored(songOfA))?.created_by).toBe(fx.teacherA.id);
  });

  it('the edit form saves for the author only', async () => {
    const form = (title: string) => {
      const data = new FormData();
      data.set('id', songOfA);
      data.set('title', `${rlsSongTitle(token)} ${title}`);
      data.set('author', 'RLS');
      data.set('level', 'beginner');
      return data;
    };
    await actAs(fx.teacherB);
    expect(await updateSongAction({}, form('taken'))).toEqual({ errors: { _form: 'save_failed' } });
    expect((await stored(songOfA))?.title).not.toContain('taken');

    await actAs(fx.teacherA);
    await expect(updateSongAction({}, form('mine'))).rejects.toThrow(`/songs/${songOfA}`);
    expect((await stored(songOfA))?.title).toContain('mine');
  });

  it("a copy of someone else's song, sections included, is the copier's own", async () => {
    await seedRow(fx.service, 'song_sections', {
      song_id: songOfA,
      section_type: 'verse',
      order_position: 1,
      chords: ['G'],
    });
    await actAs(fx.teacherB);
    const copy = await duplicateSongAction(songOfA);
    expect(copy.success).toBe(true);
    expect((await stored(copy.id!))?.created_by).toBe(fx.teacherB.id);
    expect((await setTempo(fx.teacherB, copy.id!, 77)).data).toHaveLength(1);
    const { data } = await fx.service
      .from('song_sections')
      .select('chords')
      .eq('song_id', copy.id!);
    expect(data).toEqual([{ chords: ['G'] }]);
  });
});
