/**
 * Song sections saved through the real server actions (#1266): `saveSongSection` / `deleteSongSection` run as a
 * signed-in teacher, admin, student and anonymous visitor against the dev stack. Table policies are in
 * song-sections.rls.test.ts; this proves the action layer (role check, schema, `song_id` scoping) on top.
 *
 * The accounts are real (`is_development: false`), because the actions refuse demo/test accounts by design.
 */

import { deleteSongSection, saveSongSection } from '@/app/actions/song-sections';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';

import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';
import { withFailingRequest } from '../failing-request';

describeIfRls('song sections — saved through the app actions', () => {
  let fx: TwoTeacherFixture;
  let teacher: SeededUser;
  let student: SeededUser;
  let demoTeacher: SeededUser;
  let admin: SeededUser;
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
    demoTeacher = await createSignedInRlsUser(fx.service, 'teacher', `demo-${tag}`);
    admin = await createSignedInRlsUser(fx.service, 'admin', `a-${tag}`, {
      is_development: false,
    });
    songId = await fx.seedSong('sections-actions', teacher.id);
    otherSongId = await fx.seedSong('sections-actions-other', teacher.id);
  }, 30_000);

  // The tests share one song: a failed one must not leave its section to the next.
  afterEach(async () => {
    const { error } = await fx.service.from('song_sections').delete().eq('song_id', songId);
    if (error) throw new Error(`sections: ${error.message}`);
  });

  afterAll(async () => {
    for (const user of [teacher, student, demoTeacher, admin]) {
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

  const STAFF_ONLY = { error: 'Only a teacher can edit song sections' };

  const sections = async (id: string) =>
    (
      await fx.service
        .from('song_sections')
        .select(
          'id, section_type, section_number, order_position, chords, lyrics, tab_notation, notes'
        )
        .eq('song_id', id)
    ).data ?? [];

  it('a teacher creates, edits and deletes a section; blank text is stored as null', async () => {
    await actAs(teacher);
    const first = input({
      notes: '   ',
      section_number: null,
      order_position: 4,
      tab_notation: 'e|--0--|',
    });
    expect(await saveSongSection(first)).toEqual({ success: true });
    expect(revalidatedPaths).toContain(`/dashboard/songs/${songId}`);
    const [created] = await sections(songId);
    expect(created).toMatchObject({
      section_type: 'verse',
      section_number: 1,
      order_position: 4,
      chords: ['Am', 'G'],
      lyrics: 'first line',
      tab_notation: 'e|--0--|',
      notes: null,
    });

    const edited = {
      id: created.id,
      section_type: 'chorus',
      order_position: 7,
      lyrics: 'second line',
      tab_notation: 'e|--3--|',
    };
    expect(await saveSongSection(input(edited))).toEqual({ success: true });
    expect(await sections(songId)).toEqual([expect.objectContaining(edited)]);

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
  });

  it("an admin saves a section in a teacher's song", async () => {
    await actAs(admin);
    expect(await saveSongSection(input())).toEqual({ success: true });
    expect(await sections(songId)).toEqual([expect.objectContaining({ lyrics: 'first line' })]);
  });

  it('a student is refused before the database: nothing created, edited or deleted', async () => {
    await actAs(teacher);
    await saveSongSection(input());
    const [created] = await sections(songId);

    await actAs(student);
    expect(await saveSongSection(input({ lyrics: 'student line' }))).toEqual(STAFF_ONLY);
    expect(await saveSongSection(input({ id: created.id, lyrics: 'edited' }))).toEqual(STAFF_ONLY);
    expect(await deleteSongSection({ id: created.id, song_id: songId })).toEqual(STAFF_ONLY);
    const rows = await sections(songId);
    expect(rows).toHaveLength(1);
    expect(rows[0].lyrics).toBe('first line');
  });

  it('a demo account saves and deletes nothing, not even in a song of its own', async () => {
    const song_id = await fx.seedSong('sections-actions-demo', demoTeacher.id);
    const row = { song_id, section_type: 'verse', order_position: 1, lyrics: 'first line' };
    const id = await seedRow(fx.service, 'song_sections', row);
    const refused = { error: TEST_ACCOUNT_MUTATION_ERROR };

    await actAs(demoTeacher);
    expect(await saveSongSection(input({ song_id }))).toEqual(refused);
    expect(await saveSongSection(input({ song_id, id, lyrics: 'edited' }))).toEqual(refused);
    expect(await deleteSongSection({ id, song_id })).toEqual(refused);
    expect(await sections(song_id)).toEqual([
      expect.objectContaining({ id, lyrics: 'first line' }),
    ]);
  });

  // That the caller learns of it is what counts; the words are not held here.
  it('a save and a delete that the database fails are reported', async () => {
    const reported = { error: expect.any(String) };
    await actAs(teacher);
    const failing = (method: string) => ({ method, table: 'song_sections' });
    expect(await withFailingRequest(failing('POST'), () => saveSongSection(input()))).toEqual(
      reported
    );
    expect(await sections(songId)).toEqual([]);

    await saveSongSection(input());
    const [{ id }] = await sections(songId);
    const key = { id, song_id: songId };
    expect(await withFailingRequest(failing('DELETE'), () => deleteSongSection(key))).toEqual(
      reported
    );
    expect(await sections(songId)).toHaveLength(1);
    expect(await deleteSongSection(key)).toEqual({ success: true });
  });

  it('an anonymous visitor is refused', async () => {
    actAsAnonymous();
    expect(await saveSongSection(input())).toEqual(STAFF_ONLY);
    expect(await sections(songId)).toEqual([]);
  });

  // The form's own message, not the database's: its constraint would refuse the type as well.
  it('refuses an unknown section type and a negative position, and says what is wrong', async () => {
    await actAs(teacher);
    expect(await saveSongSection(input({ section_type: 'jam' }))).toEqual({
      error: expect.stringMatching(/^Invalid option: .*"verse"/),
    });
    expect(await saveSongSection(input({ order_position: -1 }))).toEqual({
      error: expect.stringMatching(/^Too small/),
    });
    expect(await sections(songId)).toEqual([]);
  });
});
