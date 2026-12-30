/**
 * The lower half of the teacher dashboard on the real database: the studio
 * roster, "this week vs last" and the song library. One student is shared by
 * two teachers, so a query that followed the student instead of the teacher's
 * own lessons would add the other teacher's to these numbers.
 *
 * Dates are fixed: weeks are counted around Wednesday 18 March 2026, the roster
 * is read on 17 June 2026.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'crypto';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  getLibraryQuickAssign,
  getStudioRoster,
  getWeekComparison,
} from './teacher-dashboard-studio-queries';

const WEEK_NOW = new Date(2026, 2, 18, 12);
const ROSTER_NOW = new Date(2026, 5, 17, 12);
/** Added long before the roster is read: no longer a new student. */
const LONG_AGO = '2025-09-01T10:00:00Z';
const march = (day: number, hour = 12, minute = 0) =>
  new Date(2026, 2, day, hour, minute).toISOString();
const june = (day: number, hour = 12) => new Date(2026, 5, day, hour).toISOString();

describeIfRls('teacher dashboard: roster, week comparison, library', () => {
  let fx: TwoTeacherFixture;
  let newcomer: SeededUser;
  const student = { steady: '', drifting: '', silent: '', shared: '', free: '', fresh: '' };
  const song = { popular: '', second: '', third: '', deleted: '' };

  const addStudent = async (label: string, teachers: string[], created_at = LONG_AGO) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS studio ${label}`,
      created_at,
      // What the app stores for a student added without an account.
      email: `shadow_${randomUUID()}@placeholder.com`,
      is_student: true,
      is_shadow: true,
    });
    for (const teacher_id of teachers) {
      await seedRow(fx.service, 'teacher_student_links', {
        teacher_id,
        student_id: id,
        source: 'manual',
      });
    }
    return id;
  };
  const knows = (student_id: string, song_id: string, more: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'student_repertoire', { student_id, song_id, ...more });
  const lesson = (teacher: SeededUser, student_id: string, more: Record<string, unknown>) =>
    seedRow(fx.service, 'lessons', { teacher_id: teacher.id, student_id, ...more });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { teacherA: a, teacherB: b, studentB1 } = fx;
    newcomer = await createSignedInRlsUser(fx.service, 'teacher', `studio-${Date.now()}`);
    for (const user of [a, b, fx.studentA1, studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, {
        is_development: false,
        created_at: LONG_AGO,
      });
    }
    student.steady = await addStudent('steady', [a.id]);
    student.drifting = await addStudent('drifting', [a.id]);
    student.silent = await addStudent('silent', [a.id]);
    student.shared = await addStudent('shared', [a.id, b.id]);
    student.free = await addStudent('free', [a.id]);
    student.fresh = await addStudent('fresh', [a.id], june(15));
    song.popular = await fx.seedSong('studio popular');
    song.second = await fx.seedSong('studio second');
    song.third = await fx.seedSong('studio third');
    song.deleted = await fx.seedSong('studio deleted');

    // Repertoire: the most recent practice of any song decides, not the first row's.
    await knows(student.steady, song.popular, { last_practiced_at: june(1) });
    await knows(student.steady, song.second, { last_practiced_at: june(16) });
    await knows(student.steady, song.third, { current_status: 'mastered' });
    await knows(student.drifting, song.popular, { last_practiced_at: june(8) });
    await knows(student.drifting, song.second, { current_status: 'mastered' });
    await knows(student.silent, song.popular);
    await knows(student.shared, song.popular, { last_practiced_at: june(17, 9) });
    // Mastered, then deleted from the library.
    await knows(student.drifting, song.deleted, { current_status: 'mastered' });
    await knows(student.shared, song.deleted, { current_status: 'mastered' });
    const { data: deletion } = await fx.service.rpc('soft_delete_song_with_cascade', {
      song_uuid: song.deleted,
      // Nobody named: teacher B's student knows it, so its author could not delete it.
      user_uuid: null,
    });
    expect(deletion).toMatchObject({ success: true });
    // Practises without choosing a song, which the form does not ask for.
    await knows(student.free, song.third);
    for (const day of [2, 15, 9]) {
      await seedRow(fx.service, 'practice_sessions', {
        student_id: student.free,
        duration_minutes: 20,
        created_at: june(day),
      });
    }
    await knows(student.fresh, song.third);
    // Only teacher B's student knows these: no learners of teacher A.
    await knows(studentB1.id, song.second);
    await knows(studentB1.id, song.third);

    // The roster's next lesson.
    await lesson(a, student.steady, { scheduled_at: june(16) });
    await lesson(a, student.steady, { scheduled_at: june(18), deleted_at: june(17) });
    await lesson(a, student.steady, { scheduled_at: june(18, 15), status: 'CANCELLED' });
    await lesson(a, student.steady, { scheduled_at: june(26) });
    await lesson(a, student.steady, { scheduled_at: june(19) });
    await lesson(a, student.shared, { scheduled_at: june(22) });
    await lesson(b, student.shared, { scheduled_at: june(18) });

    // Weeks run from Monday to Sunday: 16–22 March is this one, 9–15 March the last.
    const taught = (scheduled_at: string, duration_minutes: number | null, more = {}) =>
      lesson(a, student.steady, { scheduled_at, duration_minutes, status: 'COMPLETED', ...more });
    await taught(march(16, 0, 30), 60);
    await taught(march(22, 23, 30), 50);
    await taught(march(18), null);
    await taught(march(15, 23, 30), 60);
    await taught(march(9, 0, 30), 30);
    await taught(march(8, 23, 30), 60);
    await taught(march(23, 0, 30), 60);
    await taught(march(17), 60, { status: 'CANCELLED' });
    await taught(march(17), 60, { deleted_at: march(17) });
    await lesson(b, student.shared, { scheduled_at: march(17), duration_minutes: 60 });

    const practised = (student_id: string, created_at: string, duration_minutes: number) =>
      seedRow(fx.service, 'practice_sessions', { student_id, created_at, duration_minutes });
    await practised(student.steady, march(16, 8), 30);
    await practised(student.shared, march(22, 20), 45);
    await practised(student.drifting, march(15, 20), 90);
    await practised(student.drifting, march(8, 20), 60);
    await practised(studentB1.id, march(17), 120);

    const homework = (teacher: SeededUser, created_at: string, more = {}) =>
      seedRow(fx.service, 'assignments', {
        teacher_id: teacher.id,
        student_id: student.shared,
        title: 'RLS studio homework',
        created_at,
        ...more,
      });
    await homework(a, march(16, 8));
    await homework(a, march(20));
    await homework(a, march(12));
    await homework(a, march(18), { deleted_at: march(18) });
    await homework(b, march(18));
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    // Profiles without an account have nothing to cascade from; their rows go with them.
    const shadows = Object.values(student).filter(Boolean);
    if (shadows.length > 0) await fx.service.from('profiles').delete().in('id', shadows);
    if (newcomer) await fx.service.auth.admin.deleteUser(newcomer.userId);
    await fx.cleanup();
  });

  describe('the roster', () => {
    const rosterOf = async (teacher: SeededUser, limit?: number) => {
      await actAs(teacher);
      return getStudioRoster(teacher.id, ROSTER_NOW, limit);
    };

    it('shows each own student once, with their songs, last practice and next own lesson', async () => {
      const { total, rows } = await rosterOf(fx.teacherA, 10);
      const row = (id: string) => rows.find((r) => r.studentId === id);

      expect(total).toBe(7);
      expect(rows.map((r) => r.studentId).sort()).toEqual(
        [...Object.values(student), fx.studentA1.id].sort()
      );
      expect(row(student.steady)).toMatchObject({
        name: 'RLS studio steady',
        // No account yet: the internal address is not the student's.
        email: null,
        songs: 3,
        masteredPct: 33,
        daysSincePractice: 1,
        health: 'good',
        nextLessonAt: expect.stringContaining(june(19).slice(0, 16)),
      });
      expect(row(student.drifting)).toMatchObject({
        songs: 2,
        masteredPct: 50,
        daysSincePractice: 9,
        health: 'needs_attention',
        nextLessonAt: null,
      });
      expect(row(student.silent)).toMatchObject({
        songs: 1,
        masteredPct: 0,
        daysSincePractice: null,
        health: 'at_risk',
      });
      expect(row(fx.studentA1.id)).toMatchObject({
        email: fx.studentA1.email,
        songs: 0,
        masteredPct: 0,
        health: 'at_risk',
      });
    });

    it('gives each teacher of a shared student that teacher’s own next lesson', async () => {
      const nextFor = async (teacher: SeededUser) =>
        (await rosterOf(teacher, 10)).rows.find((r) => r.studentId === student.shared)
          ?.nextLessonAt;
      expect(await nextFor(fx.teacherA)).toContain(june(22).slice(0, 16));
      expect(await nextFor(fx.teacherB)).toContain(june(18).slice(0, 16));
    });

    it('counts practice without a song, and gives a new student a week to start', async () => {
      const { rows } = await rosterOf(fx.teacherA, 10);
      const seen = (id: string) => {
        const { daysSincePractice, health } = rows.find((r) => r.studentId === id) ?? {};
        return { daysSincePractice, health };
      };
      expect(seen(student.free)).toEqual({ daysSincePractice: 2, health: 'good' });
      expect(seen(student.fresh)).toEqual({ daysSincePractice: null, health: 'good' });
      expect(seen(student.silent)).toEqual({ daysSincePractice: null, health: 'at_risk' });
    });

    it('puts students who need attention first, and still counts everyone when cut', async () => {
      const { total, rows } = await rosterOf(fx.teacherA, 3);
      expect(total).toBe(7);
      expect(rows.map((r) => r.health)).toEqual(['at_risk', 'at_risk', 'needs_attention']);
    });
  });

  describe('this week vs last', () => {
    it('counts the teacher’s own lessons, practice and homework, Monday to Sunday', async () => {
      await actAs(fx.teacherA);
      expect(await getWeekComparison(fx.teacherA.id, WEEK_NOW)).toEqual({
        // 60 + 50 + 45 (no length saved) minutes; 60 + 30.
        teachingHours: { curr: 2.6, prev: 1.5 },
        // 30 + 45 minutes; 90.
        practiceHours: { curr: 1.3, prev: 1.5 },
        songsAssigned: { curr: 2, prev: 1 },
      });
    });

    it('gives the other teacher only what is theirs', async () => {
      await actAs(fx.teacherB);
      expect(await getWeekComparison(fx.teacherB.id, WEEK_NOW)).toEqual({
        teachingHours: { curr: 1, prev: 0 },
        // The shared student's 45 minutes and B1's 120.
        practiceHours: { curr: 2.8, prev: 0 },
        songsAssigned: { curr: 1, prev: 0 },
      });
    });
  });

  describe('the song library', () => {
    it('ranks songs by how many of the teacher’s own students have them', async () => {
      await actAs(fx.teacherA);
      const { total, songs } = await getLibraryQuickAssign(fx.teacherA.id);
      expect(songs.map((s) => [s.id, s.learners])).toEqual([
        [song.popular, 4],
        [song.third, 3],
        [song.second, 2],
      ]);
      // Every song of the library, not only those somebody learns.
      expect(total).toBeGreaterThanOrEqual(3);
    });

    it('is cut to the asked number, most learned first', async () => {
      await actAs(fx.teacherA);
      const { songs } = await getLibraryQuickAssign(fx.teacherA.id, 1);
      expect(songs.map((s) => s.id)).toEqual([song.popular]);
    });
  });

  // Row security lets an admin read every row, so here only the queries' own
  // conditions keep the other teacher's rows out.
  it('gives a teacher who is also an admin the same numbers', async () => {
    const { teacherA: a } = fx;
    const read = async () => [
      await getStudioRoster(a.id, ROSTER_NOW, 10),
      await getWeekComparison(a.id, WEEK_NOW),
      (await getLibraryQuickAssign(a.id)).songs,
    ];
    await actAs(a);
    const asTeacher = await read();
    await updateRow(fx.service, 'profiles', a.id, { is_admin: true });
    try {
      expect(await read()).toEqual(asTeacher);
    } finally {
      await updateRow(fx.service, 'profiles', a.id, { is_admin: false });
    }
  });

  // One request returns at most 1000 rows, and a studio passes that: 40 students
  // with 26 songs each. What was cut off used to be counted as never practised.
  it('counts every song of a studio with more than 1000 of them', async () => {
    const insertAll = async (table: string, rows: Record<string, unknown>[]) => {
      const { data, error } = await fx.service.from(table).insert(rows).select('*');
      if (error) throw new Error(`${table}: ${error.message}`);
      return data as { id: string }[];
    };
    const songs = await insertAll(
      'songs',
      Array.from({ length: 170 }, (_, i) => ({ title: rlsSongTitle(`studio ${i}`) }))
    );
    const students = await insertAll(
      'profiles',
      Array.from({ length: 7 }, (_, i) => ({
        full_name: `RLS studio many ${i}`,
        is_student: true,
        is_shadow: true,
      }))
    );
    try {
      await insertAll(
        'teacher_student_links',
        students.map(({ id }) => ({ teacher_id: newcomer.id, student_id: id, source: 'manual' }))
      );
      const today = ROSTER_NOW.toISOString();
      const rows = students.flatMap(({ id: student_id }) =>
        songs.map(({ id: song_id }) => ({ student_id, song_id, last_practiced_at: today }))
      );
      await insertAll('student_repertoire', rows.slice(0, 700));
      await insertAll('student_repertoire', rows.slice(700));

      await actAs(newcomer);
      const roster = await getStudioRoster(newcomer.id, ROSTER_NOW, 10);
      expect(roster.rows.map((r) => [r.songs, r.health])).toEqual(
        students.map(() => [170, 'good'])
      );
      const library = await getLibraryQuickAssign(newcomer.id, 200);
      expect(library.songs.map((s) => s.learners)).toEqual(songs.map(() => 7));
    } finally {
      const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
      await fx.service.from('songs').delete().in('id', ids(songs));
      await fx.service.from('profiles').delete().in('id', ids(students));
    }
  });

  it('a teacher without students gets empty lists and zeros, not an error', async () => {
    await actAs(newcomer);
    const none = { curr: 0, prev: 0 };
    expect(await getStudioRoster(newcomer.id, ROSTER_NOW)).toEqual({ total: 0, rows: [] });
    expect(await getWeekComparison(newcomer.id, WEEK_NOW)).toEqual({
      teachingHours: none,
      practiceHours: none,
      songsAssigned: none,
    });
    expect(await getLibraryQuickAssign(newcomer.id)).toMatchObject({ songs: [] });
  });
});
