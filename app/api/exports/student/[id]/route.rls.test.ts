/**
 * GET /api/exports/student/[id] on the real database: who exports whom, and
 * what is in the export. The route reads with the caller's session, so a
 * column or a table that does not exist fails here.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1; teacher B is a student as well and has a
 * lesson with teacher A), an admin, a parent of A1 and an account without a role.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import ExcelJS from 'exceljs';

import type { StudentExport } from '@/lib/services/student-export/student-export.types';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';

import { GET } from './route';

type Account = Omit<SeededUser, 'client'>;

const NAME = 'Żaneta Łąk';
const NOTE = 'Zagrać refren wolniej, z metronomem, potem całość w tempie nagrania';

describeIfRls('/api/exports/student/[id] on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Account;
  let parent: Account;
  let noRole: Account;
  let songId = '';
  let newerLessonId = '';
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const call = (id: string, format = 'json') =>
    GET(apiRequest(`/api/exports/student/${id}?format=${format}`), {
      params: Promise.resolve({ id }),
    });
  const exportOf = async (id: string) => readResponse<StudentExport>(await call(id));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const add = (tag: string, role: 'admin' | 'student', flags = {}) =>
      createRlsUser(fx.service, role, `export-${tag}-${token}`, flags);
    admin = await add('admin', 'admin');
    parent = await add('parent', 'student', { is_student: false, is_parent: true });
    noRole = await add('no-role', 'student', { is_student: false });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: NAME,
      parent_id: parent.id,
    });
    await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_student: true });

    songId = await fx.seedSong('export');
    const stopped = await fx.seedSong('export stopped');
    await updateRow(fx.service, 'lessons', fx.lessonA.id, {
      scheduled_at: '2026-11-30T23:30:00Z',
      status: 'COMPLETED',
      notes: NOTE,
    });
    await seedRow(fx.service, 'lesson_songs', {
      lesson_id: fx.lessonA.id,
      song_id: songId,
      status: 'started',
    });
    // The lesson song may have opened a repertoire row already.
    const { error } = await fx.service.from('student_repertoire').upsert(
      [
        { song_id: songId, current_status: 'with_author', is_active: true },
        { song_id: stopped, current_status: 'started', is_active: false },
      ].map((row) => ({ ...row, student_id: fx.studentA1.id })),
      { onConflict: 'student_id,song_id' }
    );
    if (error) throw new Error(`seed student_repertoire failed: ${error.message}`);

    const lesson = { teacher_id: fx.teacherA.id, title: `RLS export ${token}` };
    // The later lesson was planned first: the order is that of the lessons, not of the rows.
    newerLessonId = await seedRow(fx.service, 'lessons', {
      ...lesson,
      student_id: fx.studentA1.id,
      scheduled_at: '2026-12-08T10:00:00Z',
      created_at: '2026-09-01T10:00:00Z',
    });
    await seedRow(fx.service, 'lessons', {
      ...lesson,
      student_id: fx.studentA1.id,
      scheduled_at: '2026-10-01T10:00:00Z',
      deleted_at: '2026-10-02T10:00:00Z',
    });
    await seedRow(fx.service, 'lessons', {
      ...lesson,
      student_id: fx.teacherB.id,
      scheduled_at: '2026-10-03T10:00:00Z',
    });
  }, 60_000);

  // The lessons and repertoire rows go with the accounts; the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    for (const user of [admin, parent, noRole].filter(Boolean)) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`${user.email}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it.each<[string, () => Account]>([
    ['the student', () => fx.studentA1],
    ['their teacher', () => fx.teacherA],
    ['an admin', () => admin],
  ])('%s gets the name, the lessons (newest first) and the repertoire', async (_who, user) => {
    await actAs(user());
    const { status, json } = await exportOf(fx.studentA1.id);
    expect(status).toBe(200);
    expect(json.student).toEqual({
      full_name: NAME,
      email: fx.studentA1.email,
      created_at: expect.any(String),
    });
    expect(json.lessons).toEqual([
      expect.objectContaining({ id: newerLessonId, notes: null, songs: [] }),
      expect.objectContaining({
        id: fx.lessonA.id,
        status: 'COMPLETED',
        notes: NOTE,
        songs: [expect.objectContaining({ status: 'started', title: expect.any(String) })],
      }),
    ]);
    expect(json.songs).toEqual([
      expect.objectContaining({ id: songId, status: 'with_author', title: expect.any(String) }),
    ]);
  });

  it('a teacher who is also a student exports their own data', async () => {
    await actAs(fx.teacherB);
    const { status, json } = await exportOf(fx.teacherB.id);
    expect(status).toBe(200);
    expect(json.lessons.map((lesson) => lesson.title)).toEqual([`RLS export ${token}`]);
  });

  it.each<[string, () => Account, () => string]>([
    ['another teacher', () => fx.teacherB, () => fx.studentA1.id],
    ['another student', () => fx.studentB1, () => fx.studentA1.id],
    ['a parent', () => parent, () => fx.studentA1.id],
    ['an account without a role, on itself,', () => noRole, () => noRole.id],
    ['a teacher who is not a student, on themselves,', () => fx.teacherA, () => fx.teacherA.id],
  ])('%s is refused', async (_who, user, id) => {
    await actAs(user());
    expect(await exportOf(id())).toEqual({ status: 403, json: { error: 'Access denied' } });
  });

  it('a signed-out caller is refused', async () => {
    actAsAnonymous();
    expect((await call(fx.studentA1.id)).status).toBe(401);
  });

  it('refuses an id that is not one, an unknown format and an unknown student', async () => {
    await actAs(admin);
    expect((await call('student-1')).status).toBe(400);
    expect((await call(fx.studentA1.id, 'docx')).status).toBe(400);
    expect((await call('00000000-0000-0000-0000-00000000dead')).status).toBe(404);
  });

  it('downloads a workbook with the data, under a name of plain letters', async () => {
    await actAs(fx.studentA1);
    const response = await call(fx.studentA1.id, 'xlsx');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toMatch(
      /^attachment; filename="progress-Zaneta-Lak-\d{4}-\d\d-\d\d\.xlsx"$/
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const lesson = workbook.getWorksheet('Lessons')?.getRow(3);
    // 23:30 UTC is already the next day in the studio.
    expect(lesson?.getCell(1).value).toBe('2026-12-01');
    expect(lesson?.getCell(4).value).toBe(NOTE);
    expect(workbook.getWorksheet('Songs')?.getRow(2).getCell(4).value).toBe('with author');
  });

  it('downloads a PDF', async () => {
    await actAs(fx.studentA1);
    const response = await call(fx.studentA1.id, 'pdf');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(await response.text()).toContain('(Student: Zaneta Lak)');
  });

  // The rest of the calls reach the database; only the named read fails.
  it.each(['lessons', 'student_repertoire'])(
    'answers 500, not an empty export, when reading %s fails',
    async (table) => {
      await actAs(fx.studentA1);
      const real = global.fetch;
      const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        return url.includes(`/rest/v1/${table}?`)
          ? Response.json({ code: 'XX000', message: 'secret detail' }, { status: 500 })
          : real(input, init);
      });
      try {
        expect(await exportOf(fx.studentA1.id)).toEqual({
          status: 500,
          json: { error: 'Could not prepare the export' },
        });
      } finally {
        spy.mockRestore();
      }
    }
  );
});
