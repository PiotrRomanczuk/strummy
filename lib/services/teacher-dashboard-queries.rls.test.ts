/**
 * The teacher's plan of the day on the real database: whose lessons, which day
 * and in what order. The day is the one on the server's clock, which
 * instrumentation.ts sets to the studio's; the moments below are local times, so
 * they hold wherever the suite runs. Missing values and a failed query:
 * __tests__/teacher-dashboard-queries.test.ts. The student's address:
 * teacher-dashboard-contact.rls.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getTeacherDayLessons } from './teacher-dashboard-queries';

describeIfRls('getTeacherDayLessons on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  let whole: string;

  /** 15 January 2031 and the days around it, on the server's clock. */
  const local = (day: number, ...time: number[]) => new Date(2031, 0, day, ...time);
  const DAY_START = local(15);
  const DAY_END = new Date(local(16).getTime() - 1);

  const lesson = (title: string, at: Date, over: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title,
      scheduled_at: at.toISOString(),
      ...over,
    });
  const titles = async (teacherId: string, now: Date) =>
    (await getTeacherDayLessons(teacherId, now)).map((row) => row.title);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `day-${Date.now().toString(36)}`);
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: 'Emma Day',
      skill_level: 'beginner',
      avatar_color: '#c08a3e',
    });
    // Not in the order of their hours.
    await lesson('last moment', DAY_END);
    await lesson('next midnight', local(16));
    await lesson('first moment', DAY_START);
    await lesson('the evening before', new Date(DAY_START.getTime() - 1));
    await lesson('deleted', local(15, 11), { deleted_at: new Date().toISOString() });
    await lesson('cancelled', local(15, 18), { status: 'CANCELLED' });
    await lesson('of teacher B', local(15, 12), {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentB1.id,
    });
    whole = await lesson('whole', local(15, 16), { status: 'SCHEDULED', duration_minutes: 45 });
    songId = await fx.seedSong('day');
    await updateRow(fx.service, 'songs', songId, { key: 'Em' });
    await seedRow(fx.service, 'lesson_songs', { lesson_id: whole, song_id: songId });
  }, 60_000);

  // The lessons go with the accounts.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  const OF_A = ['first moment', 'whole', 'cancelled', 'last moment'];

  it.each([
    ['its first moment', DAY_START],
    ['noon', local(15, 12)],
    ['its last moment', DAY_END],
  ])(
    'lists the lessons of one day from midnight to midnight, soonest first, at %s',
    async (_when, now) => {
      await actAs(fx.teacherA);
      expect(await titles(fx.teacherA.id, now)).toEqual(OF_A);
    }
  );

  it('the next day has its own lessons', async () => {
    await actAs(fx.teacherA);
    expect(await titles(fx.teacherA.id, local(16, 9))).toEqual(['next midnight']);
    expect(await titles(fx.teacherA.id, local(17, 9))).toEqual([]);
  });

  // An admin's session may read every lesson, so here only the query narrows the list.
  it("lists one teacher's lessons, whatever the session may read", async () => {
    await actAs(admin);
    expect(await titles(fx.teacherA.id, local(15, 12))).toEqual(OF_A);
    expect(await titles(fx.teacherB.id, local(15, 12))).toEqual(['of teacher B']);
  });

  it("a teacher does not get another teacher's day", async () => {
    await actAs(fx.teacherB);
    expect(await titles(fx.teacherB.id, local(15, 12))).toEqual(['of teacher B']);
    expect(await titles(fx.teacherA.id, local(15, 12))).toEqual([]);
  });

  it('gives the whole lesson, with its student and songs', async () => {
    const { data: song } = await fx.service.from('songs').select('title').eq('id', songId).single();
    await actAs(fx.teacherA);
    const rows = await getTeacherDayLessons(fx.teacherA.id, local(15, 12));
    const row = rows.find(({ id }) => id === whole);
    expect({ ...row, scheduledAt: Date.parse(row?.scheduledAt ?? '') }).toEqual({
      id: whole,
      scheduledAt: local(15, 16).getTime(),
      status: 'SCHEDULED',
      title: 'whole',
      studentId: fx.studentA1.id,
      studentName: 'Emma Day',
      studentEmail: fx.studentA1.email,
      studentLevel: 'beginner',
      studentColor: '#c08a3e',
      durationMinutes: 45,
      songs: [{ songId, title: song?.title, songKey: 'Em' }],
    });
  });
});
