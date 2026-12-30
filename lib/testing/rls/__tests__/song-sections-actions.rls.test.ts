/**
 * Song sections saved through the real server actions (#1266): `saveSongSection` / `deleteSongSection` run as a
 * signed-in teacher, student and anonymous visitor against the dev stack. Table policies are in
 * song-sections.rls.test.ts; this proves the action layer (role check, schema, `song_id` scoping) on top.
 *
 * The accounts are real (`is_development: false`), because the actions refuse demo/test accounts by design.
 */

import { deleteSongSection, saveSongSection } from '@/app/actions/song-sections';

import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('song sections — saved through the app actions', () => {
  let fx: TwoTeacherFixture;
  let teacher: SeededUser;
  let student: SeededUser;
  let songId: string;
  let otherSongId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `sec-act-${Date.now()}`;
    teacher = await createSignedInRlsUser(fx.service, 'teacher', `t-${tag}`, {
      is_development: false,
    });
    student = await createSignedInRlsUser(fx.service, 'student', `s-${tag}`, {
      is_development: false,
    });
    songId = await fx.seedSong('sections-actions', teacher.id);
    otherSongId = await fx.seedSong('sections-actions-other', teacher.id);
  }, 30_000);

  afterAll(async () => {
    for (const user of [teacher, student]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    // songs -> song_sections cascade.
    await fx?.cleanup();
  });

  const input = (over: Record<string, unknown> = {}) => ({
    song_id: songId,
    section_type: 'verse' as const,
    order_position: 1,
    chords: ['Am', 'G'],
    lyrics: 'first line',
    ...over,
  });

  const sections = async (id: string) =>
    (
      await fx.service
        .from('song_sections')
        .select('id, section_type, section_number, chords, lyrics, notes')
        .eq('song_id', id)
    ).data ?? [];

  it('a teacher creates, edits and deletes a section; blank text is stored as null', async () => {
    await actAs(teacher);
    expect(await saveSongSection(input({ notes: '   ' }))).toEqual({ success: true });
    const [created] = await sections(songId);
    expect(created).toMatchObject({
      section_type: 'verse',
      section_number: 1,
      chords: ['Am', 'G'],
      lyrics: 'first line',
      notes: null,
    });

    expect(
      await saveSongSection(
        input({ id: created.id, section_type: 'chorus', lyrics: 'second line' })
      )
    ).toEqual({ success: true });
    expect((await sections(songId))[0]).toMatchObject({
      section_type: 'chorus',
      lyrics: 'second line',
    });

    expect(await deleteSongSection({ id: created.id, song_id: songId })).toEqual({ success: true });
    expect(await sections(songId)).toEqual([]);
  });

  it('a section id is only edited or deleted under its own song', async () => {
    await actAs(teacher);
    expect(await saveSongSection(input())).toEqual({ success: true });
    const [created] = await sections(songId);

    // Same id, other song: the update and the delete match no row and say so, and the section is untouched.
    expect(
      await saveSongSection(input({ id: created.id, song_id: otherSongId, lyrics: 'hijacked' }))
    ).toEqual({ error: 'Section not found' });
    expect(await deleteSongSection({ id: created.id, song_id: otherSongId })).toEqual({
      error: 'Section not found',
    });
    expect((await sections(songId))[0]).toMatchObject({ lyrics: 'first line' });
    expect(await sections(otherSongId)).toEqual([]);
    await deleteSongSection({ id: created.id, song_id: songId });
  });

  it('a student is refused before the database: nothing created, edited or deleted', async () => {
    await actAs(teacher);
    await saveSongSection(input());
    const [created] = await sections(songId);

    await actAs(student);
    expect(await saveSongSection(input({ lyrics: 'student line' }))).toEqual({
      error: 'Only a teacher can edit song sections',
    });
    expect(await saveSongSection(input({ id: created.id, lyrics: 'edited' }))).toHaveProperty(
      'error'
    );
    expect(await deleteSongSection({ id: created.id, song_id: songId })).toHaveProperty('error');
    const rows = await sections(songId);
    expect(rows).toHaveLength(1);
    expect(rows[0].lyrics).toBe('first line');

    await actAs(teacher);
    await deleteSongSection({ id: created.id, song_id: songId });
  });

  it('an anonymous visitor is refused', async () => {
    actAsAnonymous();
    expect(await saveSongSection(input())).toHaveProperty('error');
    expect(await sections(songId)).toEqual([]);
  });

  it('refuses an invalid section type and out-of-range numbers', async () => {
    await actAs(teacher);
    expect(await saveSongSection(input({ section_type: 'jam' }))).toHaveProperty('error');
    expect(await saveSongSection(input({ order_position: -1 }))).toHaveProperty('error');
    expect(await sections(songId)).toEqual([]);
  });
});
