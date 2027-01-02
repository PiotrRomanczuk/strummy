/** GET /api/lessons/search on the real database: whose lessons it finds, and by what. */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { GET } from './route';

type Found = { lessons: { title: string }[]; limit: number; offset: number; hasMore: boolean };

describeIfRls('/api/lessons/search on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  const token = `find${Date.now().toString(36)}`;

  const call = (params: Record<string, string>) =>
    GET(apiRequest(`/api/lessons/search?${new URLSearchParams(params)}`));
  const search = async (params: Record<string, string> = {}) => {
    const { status, json } = await readResponse<Found>(await call({ q: token, ...params }));
    expect(status).toBe(200);
    return json;
  };
  /** Titles without the token, in the order of the answer. */
  const titles = async (params?: Record<string, string>) =>
    (await search(params)).lessons.map((lesson) => lesson.title.replace(` ${token}`, ''));
  const sorted = async (params?: Record<string, string>) => (await titles(params)).sort();

  // Created in the order scales, chords, riffs; held in the order riffs, scales, chords.
  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'lesson-search');
    const add = (title: string, scheduled_at: string, day: number, more = {}) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `${title} ${token}`,
        created_at: `2026-01-0${day}T10:00:00Z`,
        scheduled_at,
        ...more,
      });
    await add('Scales', '2026-05-10T10:00:00Z', 1, { notes: `50% slower, ${token}` });
    await add('Chords', '2026-06-10T10:00:00Z', 2, { status: 'COMPLETED' });
    await add('Riffs', '2026-04-10T10:00:00Z', 3);
    await add('Deleted', '2026-05-10T10:00:00Z', 4, { deleted_at: '2026-05-11T10:00:00Z' });
    const ofB = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    await add('Other', '2026-05-10T10:00:00Z', 5, ofB);
  }, 60_000);

  beforeEach(() => actAs(fx.teacherA));

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin]);
  });

  it('refuses a signed-out caller (401)', async () => {
    actAsAnonymous();
    expect((await call({ q: token })).status).toBe(401);
  });

  it("finds a teacher's own lessons, never another teacher's or a deleted one", async () => {
    expect(await sorted()).toEqual(['Chords', 'Riffs', 'Scales']);
    expect(await titles({ teacherId: fx.teacherB.id })).toEqual([]);
    expect(await titles({ studentId: fx.studentB1.id })).toEqual([]);
    await actAs(fx.teacherB);
    expect(await titles()).toEqual(['Other']);
  });

  it("finds a student's own lessons", async () => {
    await actAs(fx.studentA1);
    expect(await sorted()).toEqual(['Chords', 'Riffs', 'Scales']);
    await actAs(fx.studentB1);
    expect(await titles()).toEqual(['Other']);
  });

  it("finds every teacher's lessons for an admin, or one teacher's or student's", async () => {
    if (!admin) throw new Error('no admin');
    await actAs(admin);
    expect(await sorted()).toEqual(['Chords', 'Other', 'Riffs', 'Scales']);
    expect(await titles({ teacherId: fx.teacherB.id })).toEqual(['Other']);
    expect(await sorted({ studentId: fx.studentA1.id })).toEqual(['Chords', 'Riffs', 'Scales']);
  });

  it('looks in the title and the notes, in any letter case, and takes the text literally', async () => {
    expect(await titles({ q: `sCALES ${token}` })).toEqual(['Scales']);
    expect(await titles({ q: `50% SLOWER, ${token}` })).toEqual(['Scales']);
    expect(await titles({ q: `% ${token}` })).toEqual([]);
  });

  it('filters by status in any letter case and refuses an unknown one (400)', async () => {
    expect(await titles({ status: 'COMPLETED' })).toEqual(['Chords']);
    expect(await sorted({ status: 'scheduled' })).toEqual(['Riffs', 'Scales']);
    expect(await readResponse(await call({ status: 'BOGUS' }))).toEqual({
      status: 400,
      json: { error: 'Invalid status filter' },
    });
  });

  it('filters by the date of the lesson, together with the other filters', async () => {
    expect(await sorted({ dateFrom: '2026-05-01' })).toEqual(['Chords', 'Scales']);
    expect(await sorted({ dateTo: '2026-05-31' })).toEqual(['Riffs', 'Scales']);
    const may = { dateFrom: '2026-05-01', dateTo: '2026-05-31' };
    expect(await titles({ ...may, status: 'SCHEDULED' })).toEqual(['Scales']);
    expect(await titles({ ...may, status: 'COMPLETED' })).toEqual([]);
  });

  it('includes a lesson that starts exactly at either end of the range', async () => {
    const start = '2026-05-10T10:00:00Z';
    expect(await titles({ dateFrom: start, dateTo: '2026-05-31' })).toEqual(['Scales']);
    expect(await titles({ dateFrom: '2026-05-01', dateTo: start })).toEqual(['Scales']);
  });

  it('applies the text, student, status and date filters together', async () => {
    if (!admin) throw new Error('no admin');
    await actAs(admin);
    const filters = { dateFrom: '2026-05-01', dateTo: '2026-06-30', status: 'SCHEDULED' };
    expect(await sorted(filters)).toEqual(['Other', 'Scales']);
    const ofA1 = { ...filters, studentId: fx.studentA1.id };
    // Chords is in this range: only its status leaves it out.
    expect(await titles(ofA1)).toEqual(['Scales']);
    expect(await titles({ ...ofA1, q: `Other ${token}` })).toEqual([]);
    // Scales is scheduled too: only the end of the range leaves it out.
    expect(await titles({ ...ofA1, dateFrom: '2026-04-01', dateTo: '2026-04-30' })).toEqual([
      'Riffs',
    ]);
  });

  it('sorts by the requested field and way; newest first otherwise', async () => {
    expect(await titles()).toEqual(['Riffs', 'Chords', 'Scales']);
    expect(await titles({ sortBy: 'bogus', sortOrder: 'asc' })).toEqual([
      'Riffs',
      'Chords',
      'Scales',
    ]);
    expect(await titles({ sortBy: 'title', sortOrder: 'asc' })).toEqual([
      'Chords',
      'Riffs',
      'Scales',
    ]);
    expect(await titles({ sortBy: 'scheduled_at' })).toEqual(['Chords', 'Scales', 'Riffs']);
  });

  it('gives a page at a time and says whether there may be more', async () => {
    const first = await search({ limit: '2' });
    expect(first).toMatchObject({ limit: 2, offset: 0, hasMore: true });
    expect(first.lessons).toHaveLength(2);
    const rest = await search({ limit: '2', offset: '2' });
    expect(rest).toMatchObject({ limit: 2, offset: 2, hasMore: false });
    expect(rest.lessons.map((lesson) => lesson.title)).toEqual([`Scales ${token}`]);
    expect(await search()).toMatchObject({ limit: 20, offset: 0, hasMore: false });
  });

  it('answers 500, not an empty result, when the lessons cannot be read', async () => {
    const response = await withFailingRequest({ table: 'lessons' }, () => call({ q: token }));
    expect(response.status).toBe(500);
  });
});
