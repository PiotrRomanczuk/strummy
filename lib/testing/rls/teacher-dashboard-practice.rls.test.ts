/**
 * What the teacher reads about practice and lessons: "no practice logged in N
 * days" (which practice counts, and that a long list never hides it), and that
 * a cancelled lesson is not teaching time.
 *
 * Read as the signed-in teacher through the functions the pages call. The demo
 * flag of the fixture accounts makes them count as claimed without signing in.
 */
import '@/tests/helpers/no-log-persist';

import {
  getAtRiskStudents,
  getWeekDensity,
} from '@/lib/services/teacher-dashboard-backfill-queries';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const now = new Date();
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const token = `RLS practice ${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

describeIfRls("the teacher's view of practice and lessons", () => {
  let fx: TwoTeacherFixture;
  let songs: string[] = [];
  const accounts: string[] = [];

  /** A student of teacher A, added a month ago. */
  const student = async (label: string, addedAt = ago(30 * DAY)) => {
    const user = await createRlsUser(fx.service, 'student', `${label}-${now.getTime()}`);
    accounts.push(user.userId);
    await updateRow(fx.service, 'profiles', user.id, { created_at: addedAt });
    const link = await fx.service.rpc('ensure_teacher_student_link', {
      p_teacher_id: fx.teacherA.id,
      p_student_id: user.id,
    });
    if (link.error) throw new Error(`link: ${link.error.message}`);
    return user.id;
  };
  /** `last_practiced_at` per song, the way the practice trigger leaves it. */
  const learn = async (studentId: string, dates: (string | null)[]) => {
    const { error } = await fx.service.from('student_repertoire').insert(
      dates.map((last_practiced_at, i) => ({
        student_id: studentId,
        song_id: songs[i],
        last_practiced_at,
      }))
    );
    if (error) throw new Error(`repertoire: ${error.message}`);
  };
  const practiseWithoutSong = (studentId: string, createdAt: string) =>
    seedRow(fx.service, 'practice_sessions', {
      student_id: studentId,
      duration_minutes: 30,
      created_at: createdAt,
    });
  const flagOf = async (studentId: string) => {
    await actAs(fx.teacherA);
    const flag = (await getAtRiskStudents(fx.teacherA.id, now, 100)).find(
      (s) => s.studentId === studentId
    );
    return flag ? (flag.daysSincePractice ?? 'never') : false;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { data, error } = await fx.service
      .from('songs')
      .insert(Array.from({ length: 350 }, (_, i) => ({ title: `${token} ${i}`, author: token })))
      .select('id');
    if (error) throw new Error(`songs: ${error.message}`);
    songs = (data as { id: string }[]).map((row) => row.id);
  }, 60_000);

  // Songs in learning, sessions and links go with the accounts.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    for (const uid of accounts) {
      const { error } = await fx.service.auth.admin.deleteUser(uid);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    const { error } = await fx.service.from('songs').delete().eq('author', token);
    if (error) failures.push(`songs: ${error.message}`);
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('practice without a song counts like any other', async () => {
    const yesterday = await student('free-yesterday');
    await learn(yesterday, [ago(20 * DAY)]);
    await practiseWithoutSong(yesterday, ago(DAY));
    expect(await flagOf(yesterday)).toBe(false);

    const tenDays = await student('free-ten');
    await learn(tenDays, [ago(20 * DAY)]);
    await practiseWithoutSong(tenDays, ago(10 * DAY));
    expect(await flagOf(tenDays)).toBe(10);
  });

  it('the newest of several songs decides, whatever was never practised', async () => {
    const id = await student('several');
    await learn(id, [ago(30 * DAY), null, ago(8 * DAY), ago(12 * DAY)]);
    expect(await flagOf(id)).toBe(8);
  });

  it.each([
    ['six days and 23 hours', 7 * DAY - HOUR, false],
    ['seven days', 7 * DAY, 7],
  ])('%s without practice', async (_what, gap, flag) => {
    const id = await student(`gap-${gap}`);
    await learn(id, [ago(gap)]);
    expect(await flagOf(id)).toBe(flag);
  });

  it('a student added this week is not told off before the first practice', async () => {
    const fresh = await student('fresh', ago(6 * DAY));
    const older = await student('older', ago(8 * DAY));
    for (const id of [fresh, older]) await learn(id, [null]);
    expect(await flagOf(fresh)).toBe(false);
    expect(await flagOf(older)).toBe('never');
  });

  it('a student with nothing to practise yet is not flagged', async () => {
    expect(await flagOf(await student('no-songs'))).toBe(false);
  });

  // Three students with 350 songs each: more rows than the API returns at once.
  it('practice of today is seen among more than a thousand songs', async () => {
    const ids: string[] = [];
    for (const label of ['many-a', 'many-b', 'many-c']) {
      const id = await student(label);
      await learn(id, [ago(HOUR), ...Array<string>(349).fill(ago(34 * DAY))]);
      ids.push(id);
    }
    for (const id of ids) expect(await flagOf(id)).toBe(false);
  });

  it('a cancelled lesson is not teaching time in the week ahead', async () => {
    await actAs(fx.teacherB);
    const taught = async () =>
      (await getWeekDensity(fx.teacherB.id, now)).reduce((sum, day) => sum + day.count, 0);
    const before = await taught();
    for (const status of ['SCHEDULED', 'CANCELLED']) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
        title: token,
        scheduled_at: now.toISOString(),
        status,
      });
    }
    expect(await taught()).toBe(before + 1);
  });
});
