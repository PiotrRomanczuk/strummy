/**
 * GET /api/lessons on the real database: the filters, the order and the pages
 * of a teacher's list. Who sees whose lessons is in route.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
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

type Row = {
  id: string;
  title: string | null;
  date: string;
  start_time: string;
  profile: { id: string; full_name: string };
  teacher_profile: { id: string; full_name: string };
  lesson_songs: { song: { title: string } }[];
};
type LessonList = {
  lessons: Row[];
  count: number;
  pagination: { total: number; page: number; limit: number };
};

const FIXTURE_TITLE = 'RLS fixture lesson';

describeIfRls('GET /api/lessons — filters, order and pages', () => {
  let fx: TwoTeacherFixture;
  let second: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let songTitle = '';

  const list = async (query = '') => {
    const { status, json } = await readResponse<LessonList>(
      await GET(apiRequest(`/api/lessons${query}`))
    );
    expect(status).toBe(200);
    return json;
  };
  const titles = async (query = '') => (await list(query)).lessons.map((lesson) => lesson.title);

  // Teacher A: the fixture's lesson with A1, then (older first) two more with a
  // second student and a deleted one.
  beforeAll(async () => {
    fx = await seedTwoTeachers();
    second = await createRlsUser(fx.service, 'student', 'lesson-list');
    const add = (title: string, created_at: string, more = {}) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: second?.id,
        scheduled_at: '2031-03-04T12:30:00Z',
        title,
        created_at,
        ...more,
      });
    const oldest = await add('oldest', '2026-01-01T10:00:00Z', { status: 'COMPLETED' });
    await add('middle', '2026-02-01T10:00:00Z');
    await add('deleted', '2026-03-01T10:00:00Z', { deleted_at: '2026-03-02T10:00:00Z' });
    const songId = await fx.seedSong('lesson-list');
    await seedRow(fx.service, 'lesson_songs', { lesson_id: oldest, song_id: songId });
    const { data } = await fx.service.from('songs').select('title').eq('id', songId).single();
    songTitle = data?.title;
  }, 60_000);

  beforeEach(() => actAs(fx.teacherA));

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [second]);
  });

  it('newest first, without the deleted lesson; oldest first on request', async () => {
    expect(await titles()).toEqual([FIXTURE_TITLE, 'middle', 'oldest']);
    expect(await titles('?sort=created_at&sortOrder=asc')).toEqual([
      'oldest',
      'middle',
      FIXTURE_TITLE,
    ]);
  });

  it('sorts by creation when the requested field is not a sort field', async () => {
    expect(await titles('?sort=notes')).toEqual([FIXTURE_TITLE, 'middle', 'oldest']);
  });

  it('filters by status in any letter case; "all" is no filter', async () => {
    expect(await titles('?filter=COMPLETED')).toEqual(['oldest']);
    expect(await titles('?filter=completed')).toEqual(['oldest']);
    expect(await titles('?filter=all')).toHaveLength(3);
  });

  it('filters by student, and by a person on either side of the lesson', async () => {
    expect(await titles(`?studentId=${fx.studentA1.id}`)).toEqual([FIXTURE_TITLE]);
    expect(await titles(`?userId=${second?.id}`)).toEqual(['middle', 'oldest']);
    expect(await titles(`?userId=${fx.teacherA.id}`)).toHaveLength(3);
  });

  it('gives each page its own lessons and the total of all of them', async () => {
    const first = await list('?limit=2&page=1');
    expect(first.lessons.map((lesson) => lesson.title)).toEqual([FIXTURE_TITLE, 'middle']);
    expect(first.pagination).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(first.count).toBe(3);
    expect(await titles('?limit=2&page=2')).toEqual(['oldest']);
  });

  it('carries the people, the songs and the day of the lesson', async () => {
    const [lesson] = (await list('?filter=COMPLETED')).lessons;
    expect(lesson).toMatchObject({
      profile: { id: second?.id, full_name: 'RLS student lesson-list' },
      teacher_profile: { id: fx.teacherA.id },
      lesson_songs: [{ song: { title: songTitle } }],
      date: '2031-03-04',
    });
    expect(lesson.start_time).toMatch(/^\d\d:30$/);
  });

  it('lists a lesson that has only its people and a time', async () => {
    const people = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    const scheduled_at = '2031-03-04T12:30:00Z';
    const id = await seedRow(fx.service, 'lessons', { ...people, scheduled_at });
    await actAs(fx.teacherB);
    const { lessons } = await list();
    expect(lessons).toHaveLength(2);
    expect(lessons.find((lesson) => lesson.id === id)).toMatchObject({
      title: null,
      notes: null,
      lesson_songs: [],
      date: '2031-03-04',
    });
  });

  it('answers 500, not an empty list, when the lessons cannot be read', async () => {
    const response = await withFailingRequest({ table: 'lessons' }, () =>
      GET(apiRequest('/api/lessons'))
    );
    expect(response.status).toBe(500);
  });
});
