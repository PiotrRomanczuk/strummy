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
