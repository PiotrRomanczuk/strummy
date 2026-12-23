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
    expect(result.summary?.errors).toBe(0);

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
});
