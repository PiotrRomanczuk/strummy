/**
 * importCsvSongs on the real database, repertoire rows only: an entry the
 * student already has keeps its status, and a song the import creates is a draft.
 *
 * @see app/actions/import-csv-songs.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { importCsvSongs } from './import-csv-songs';

describeIfRls('importCsvSongs — keeps what the student already has', () => {
  let fx: TwoTeacherFixture;
  let masteredSong: string;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  // Nothing like the fixture title: a title that is 30% similar is linked to the existing song.
  const newTitle = `Qvzx ${token.split('').reverse().join('')} wholly new`;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Real accounts on both sides: a real teacher does not see the demo cohort's rows.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    masteredSong = await fx.seedSong(`import-mastered-${token}`);
    const { error } = await fx.service.from('student_repertoire').insert({
      student_id: fx.studentA1.id,
      song_id: masteredSong,
      assigned_by: fx.teacherA.id,
      current_status: 'mastered',
    });
    if (error) throw new Error(`seed repertoire failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    // The import created this song itself; nothing else carries the token.
    await fx.service.from('songs').delete().eq('title', newTitle);
    await fx.cleanup();
  });

  it('leaves a mastered entry mastered and adds the new song as a draft', async () => {
    await actAs(fx.teacherA);

    const result = await importCsvSongs({
      studentId: fx.studentA1.id,
      repertoireOnly: true,
      validateOnly: false,
      rows: [
        { date: '', title: rlsSongTitle(`import-mastered-${token}`), author: 'RLS fixture' },
        { date: '', title: newTitle, author: 'Import Author' },
      ],
    });

    expect(result).toMatchObject({ success: true });
    // One added: the entry the student already had is kept, not counted.
    expect(result.summary).toMatchObject({ errors: 0, repertoireAdded: 1 });

    const { data: kept } = await fx.service
      .from('student_repertoire')
      .select('current_status')
      .eq('student_id', fx.studentA1.id)
      .eq('song_id', masteredSong)
      .single();
    expect(kept?.current_status).toBe('mastered');

    const { data: created } = await fx.service
      .from('songs')
      .select('id, is_draft')
      .eq('title', newTitle);
    expect(created).toHaveLength(1);
    expect(created?.[0].is_draft).toBe(true);

    const { data: added } = await fx.service
      .from('student_repertoire')
      .select('current_status')
      .eq('student_id', fx.studentA1.id)
      .eq('song_id', created![0].id);
    expect(added).toEqual([{ current_status: 'to_learn' }]);
  });

  it('puts a song the student had removed back, with its old status', async () => {
    const { error } = await fx.service
      .from('student_repertoire')
      .update({ is_active: false })
      .eq('student_id', fx.studentA1.id)
      .eq('song_id', masteredSong);
    expect(error).toBeNull();
    await actAs(fx.teacherA);

    const result = await importCsvSongs({
      studentId: fx.studentA1.id,
      repertoireOnly: true,
      rows: [{ date: '', title: rlsSongTitle(`import-mastered-${token}`), author: 'RLS fixture' }],
    });

    expect(result.summary).toMatchObject({ errors: 0, repertoireAdded: 1 });
    const { data } = await fx.service
      .from('student_repertoire')
      .select('current_status, is_active')
      .eq('student_id', fx.studentA1.id)
      .eq('song_id', masteredSong)
      .single();
    expect(data).toEqual({ current_status: 'mastered', is_active: true });
  });

  it('fails the row when the repertoire write is refused', async () => {
    // A real teacher does not see a demo student's rows, so the insert is refused.
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: true });
    const other = await fx.seedSong(`import-refused-${token}`);
    try {
      await actAs(fx.teacherA);

      const result = await importCsvSongs({
        studentId: fx.studentA1.id,
        repertoireOnly: true,
        rows: [{ date: '', title: rlsSongTitle(`import-refused-${token}`), author: 'RLS fixture' }],
      });

      expect(result.summary).toMatchObject({ errors: 1, repertoireAdded: 0 });
      expect(result.results?.[0]).toMatchObject({
        success: false,
        error: 'Failed to add the song to the repertoire',
      });
      const { data } = await fx.service
        .from('student_repertoire')
        .select('id')
        .eq('student_id', fx.studentA1.id)
        .eq('song_id', other);
      expect(data).toEqual([]);
    } finally {
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
    }
  });

  it('an admin imports for any student; another teacher is refused and writes nothing', async () => {
    admin = await createRlsUser(fx.service, 'admin', `import-admin-${token}`, {
      is_development: false,
    });
    await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_development: false });
    const adminSong = await fx.seedSong(`import-by-admin-${token}`);
    const rows = [
      { date: '', title: rlsSongTitle(`import-by-admin-${token}`), author: 'RLS fixture' },
    ];
    const inRepertoire = async () => {
      const { data } = await fx.service
        .from('student_repertoire')
        .select('id')
        .eq('student_id', fx.studentA1.id)
        .eq('song_id', adminSong);
      return (data ?? []).length;
    };

    await actAs(fx.teacherB);
    const refused = await importCsvSongs({
      studentId: fx.studentA1.id,
      repertoireOnly: true,
      rows,
    });
    expect(refused).toEqual({ success: false, error: 'Unauthorized' });
    expect(await inRepertoire()).toBe(0);

    await actAs(admin);
    const imported = await importCsvSongs({
      studentId: fx.studentA1.id,
      repertoireOnly: true,
      rows,
    });
    expect(imported.summary).toMatchObject({ errors: 0, repertoireAdded: 1 });
    expect(await inRepertoire()).toBe(1);
  });
});
