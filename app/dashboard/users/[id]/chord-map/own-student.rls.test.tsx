/**
 * #2085 under real sessions on the dev stack: another teacher's student is a
 * 404 on the teacher's chord map and import pages, and the CSV import action
 * refuses them before writing anything. Only Next's navigation and the
 * page's heavy client component are faked.
 */
import '@/tests/helpers/no-log-persist';

import { importCsvSongs } from '@/app/actions/import-csv-songs';
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import SongImportPage from '../import/page';
import StudentChordMapPage from './page';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('@/components/chord-map', () => ({ ChordMap: () => null }));
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
}));

describeIfRls('teacher pages of one student: own students only', () => {
  let fx: TwoTeacherFixture;
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  // The RLS fixture accounts are development accounts; let them write so the
  // action reaches its own-student check.
  const demoWrites = process.env.DEMO_WRITES_ENABLED;

  beforeAll(async () => {
    process.env.DEMO_WRITES_ENABLED = 'true';
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (demoWrites === undefined) delete process.env.DEMO_WRITES_ENABLED;
    else process.env.DEMO_WRITES_ENABLED = demoWrites;
    await fx?.cleanup();
  });

  it("chord map and import page: 404 for another teacher's student, shown for one's own", async () => {
    await actAs(fx.teacherA);
    await expect(StudentChordMapPage(params(fx.studentB1.id))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(SongImportPage(params(fx.studentB1.id))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(StudentChordMapPage(params(fx.studentA1.id))).resolves.toBeTruthy();
    await expect(SongImportPage(params(fx.studentA1.id))).resolves.toBeTruthy();
  });

  it("importCsvSongs refuses another teacher's student and writes nothing", async () => {
    const title = `RLS import 2085 ${Date.now()}`;
    await actAs(fx.teacherA);
    const refused = await importCsvSongs({
      studentId: fx.studentB1.id,
      rows: [{ date: '', title, author: 'RLS' }],
      repertoireOnly: true,
    });
    expect(refused).toEqual({ success: false, error: 'Unauthorized' });
    const { data } = await fx.service.from('songs').select('id').eq('title', title);
    expect(data).toEqual([]);
  });

  it("importCsvSongs imports lessons and repertoire for the student's own teacher", async () => {
    // Distinct words: the importer fuzzy-matches titles, so a shared long prefix
    // would make every row "the same song".
    const token = Date.now().toString(36);
    const rows = [
      { date: '03.02.2020', title: `Xylophone waltz ${token}`, author: 'RLS' },
      { date: '03.02.2020', title: `Banjo morning ${token}`, author: '' },
      { date: '31.02.2020', title: `Cello bad date ${token}`, author: 'RLS' },
      { date: '', title: `Didgeridoo dusk ${token}`, author: 'RLS' },
    ];
    const songIds = async () =>
      ((await fx.service.from('songs').select('id').like('title', `% ${token}`)).data ?? []).map(
        (r) => r.id as string
      );
    try {
      await actAs(fx.teacherA);
      const preview = await importCsvSongs({
        studentId: fx.studentA1.id,
        rows,
        validateOnly: true,
      });
      expect(preview.summary).toMatchObject({ totalRows: 4, lessonsCreated: 0, errors: 1 });
      expect(await songIds()).toEqual([]);

      const first = await importCsvSongs({ studentId: fx.studentA1.id, rows });
      expect(first.summary).toMatchObject({
        totalRows: 4,
        songsCreated: 3,
        lessonsCreated: 1,
        repertoireAdded: 1,
        errors: 1,
      });
      expect(first.results?.find((r) => r.title.includes('bad date'))?.error).toMatch(
        /Invalid date/
      );
      const ids = await songIds();
      expect(ids).toHaveLength(3);
      const { data: linked } = await fx.service
        .from('lesson_songs')
        .select('song_id')
        .in('song_id', ids);
      expect(linked).toHaveLength(2);

      const again = await importCsvSongs({ studentId: fx.studentA1.id, rows: rows.slice(0, 2) });
      expect(again.summary).toMatchObject({
        lessonsCreated: 0,
        lessonsExisting: 1,
        songsCreated: 0,
      });
      const repertoire = await importCsvSongs({
        studentId: fx.studentA1.id,
        rows: [rows[3]],
        repertoireOnly: true,
      });
      // Already in the repertoire from the first import: kept as it is, not counted again.
      expect(repertoire.summary).toMatchObject({ songsCreated: 0, repertoireAdded: 0 });
    } finally {
      const ids = await songIds();
      if (ids.length > 0) {
        await fx.service.from('lesson_songs').delete().in('song_id', ids);
        await fx.service.from('student_repertoire').delete().in('song_id', ids);
        await fx.service.from('songs').delete().in('id', ids);
      }
      await fx.service.from('lessons').delete().eq('student_id', fx.studentA1.id);
    }
  }, 60_000);

  it('importCsvSongs refuses a development account without demo writes, and invalid input', async () => {
    await actAs(fx.teacherA);
    process.env.DEMO_WRITES_ENABLED = 'false';
    const guarded = await importCsvSongs({
      studentId: fx.studentA1.id,
      rows: [{ date: '', title: 'never written', author: '' }],
    });
    process.env.DEMO_WRITES_ENABLED = 'true';
    expect(guarded.success).toBe(false);
    const invalid = await importCsvSongs({ studentId: fx.studentA1.id, rows: [] });
    expect(invalid).toEqual({ success: false, error: 'At least one row is required' });
  });

  it("importCsvSongs still lets the student's own teacher through (validate only)", async () => {
    await actAs(fx.teacherA);
    const result = await importCsvSongs({
      studentId: fx.studentA1.id,
      rows: [{ date: '', title: `RLS import 2085 ok ${Date.now()}`, author: 'RLS' }],
      repertoireOnly: true,
      validateOnly: true,
    });
    expect(result.success).toBe(true);
  });
});
