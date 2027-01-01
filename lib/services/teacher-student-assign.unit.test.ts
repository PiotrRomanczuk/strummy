import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

jest.mock('server-only', () => ({}));
const logError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...a: unknown[]) => logError(...a), info: jest.fn() }),
}));

import { getStudentCollaborations, insertTeacherStudentLink } from './teacher-student-assign';

type Result = { data?: unknown; error?: { message: string; code?: string } | null };
type Call = { method: string; args: unknown[] };

/** A chainable, awaitable stand-in for one PostgREST query; records every call. */
function query(result: Result, calls: Call[]) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'order', 'limit', 'maybeSingle', 'insert']) {
    chain[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return chain;
    };
  }
  chain.then = (resolve: (r: Result) => unknown) => resolve({ data: null, error: null, ...result });
  return chain;
}

/** Hand-built client: results are handed out per table, in call order. */
function fakeDb(plan: Record<string, Result[]>) {
  const calls: Record<string, Call[][]> = {};
  const db = {
    from: (table: string) => {
      const next = plan[table]?.shift();
      if (!next) throw new Error(`unexpected query on ${table}`);
      const own: Call[] = [];
      (calls[table] ??= []).push(own);
      return query(next, own);
    },
  } as unknown as SupabaseClient<Database>;
  return { db, calls };
}

const T = 'teacher-1';
const S = 'student-1';
const okTeacher: Result = { data: { is_teacher: true, is_active: true, deleted_at: null } };
const okStudent: Result = {
  data: { is_student: true, deleted_at: null, deletion_requested_at: null },
};

beforeEach(() => logError.mockClear());

describe('insertTeacherStudentLink', () => {
  it('refuses a teacher assigned to themselves without touching the database', async () => {
    const { db } = fakeDb({});
    expect(await insertTeacherStudentLink(db, T, T)).toEqual({ refusal: 'not_a_student' });
  });

  it('inserts a manual link and reports assigned', async () => {
    const { db, calls } = fakeDb({
      profiles: [okTeacher, okStudent],
      teacher_student_links: [{ error: null }],
    });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ status: 'assigned' });
    expect(calls.teacher_student_links[0]).toEqual([
      { method: 'insert', args: [{ teacher_id: T, student_id: S, source: 'manual' }] },
    ]);
  });

  it.each([
    ['not a teacher', { is_teacher: false, is_active: true, deleted_at: null }],
    ['inactive', { is_teacher: true, is_active: false, deleted_at: null }],
    ['deleted', { is_teacher: true, is_active: true, deleted_at: '2026-01-01' }],
  ])('refuses a target that is %s, and inserts nothing', async (_name, row) => {
    const { db, calls } = fakeDb({ profiles: [{ data: row }, okStudent] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'not_an_active_teacher' });
    expect(calls.teacher_student_links).toBeUndefined();
  });

  it('refuses a target that does not exist', async () => {
    const { db } = fakeDb({ profiles: [{ data: null }, okStudent] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'not_an_active_teacher' });
  });

  it.each([
    ['not a student', { is_student: false, deleted_at: null, deletion_requested_at: null }],
    ['deleted', { is_student: true, deleted_at: '2026-01-01', deletion_requested_at: null }],
    ['deletion requested', { is_student: true, deleted_at: null, deletion_requested_at: 'x' }],
  ])('refuses a subject that is %s, and inserts nothing', async (_name, row) => {
    const { db, calls } = fakeDb({ profiles: [okTeacher, { data: row }] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'not_a_student' });
    expect(calls.teacher_student_links).toBeUndefined();
  });

  it('answers failed when the teacher lookup errors', async () => {
    const { db } = fakeDb({ profiles: [{ error: { message: 'boom' } }, okStudent] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'failed' });
  });

  it('answers failed when the student lookup errors', async () => {
    const { db } = fakeDb({ profiles: [okTeacher, { error: { message: 'boom' } }] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'failed' });
  });

  it('is idempotent: the active-link unique index answers already_active', async () => {
    const { db } = fakeDb({
      profiles: [okTeacher, okStudent],
      teacher_student_links: [{ error: { message: 'dup', code: '23505' } }],
    });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ status: 'already_active' });
    expect(logError).not.toHaveBeenCalled();
  });

  it('resumes an ended collaboration by inserting a new active row', async () => {
    // The ended link is history; only the active-row unique index can refuse.
    const { db, calls } = fakeDb({
      profiles: [okTeacher, okStudent],
      teacher_student_links: [{ error: null }],
    });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ status: 'assigned' });
    expect(calls.teacher_student_links).toHaveLength(1);
  });

  it('maps any other database error to failed and logs it', async () => {
    const { db } = fakeDb({
      profiles: [okTeacher, okStudent],
      teacher_student_links: [{ error: { message: 'secret db text', code: '42501' } }],
    });
    const outcome = await insertTeacherStudentLink(db, T, S);
    expect(outcome).toEqual({ refusal: 'failed' });
    expect(JSON.stringify(outcome)).not.toContain('secret db text');
    expect(logError).toHaveBeenCalledWith('Could not insert the link', {
      error: 'secret db text',
      code: '42501',
    });
  });
});

describe('getStudentCollaborations', () => {
  const linkRow = (id: string, teacher: unknown, ended: string | null = null) => ({
    id,
    teacher_id: `t-${id}`,
    created_at: `2026-01-0${id}`,
    ended_at: ended,
    teacher,
  });

  it('maps links and teachers, falling back from name to email to a dash', async () => {
    const { db } = fakeDb({
      teacher_student_links: [
        {
          data: [
            linkRow('3', { full_name: '  Anna Kowalska ', email: 'a@x.pl' }),
            linkRow('2', { full_name: ' ', email: 'b@x.pl' }, '2026-02-01'),
            linkRow('1', null),
          ],
        },
      ],
      profiles: [
        {
          data: [
            { id: 'p1', full_name: 'Jan', email: 'j@x.pl' },
            { id: 'p2', full_name: null, email: 'k@x.pl' },
            { id: 'p3', full_name: null, email: null },
          ],
        },
      ],
    });
    const result = await getStudentCollaborations(db, S);
    expect(result.links).toEqual([
      {
        id: '3',
        teacherId: 't-3',
        teacherName: 'Anna Kowalska',
        createdAt: '2026-01-03',
        endedAt: null,
      },
      {
        id: '2',
        teacherId: 't-2',
        teacherName: 'b@x.pl',
        createdAt: '2026-01-02',
        endedAt: '2026-02-01',
      },
      { id: '1', teacherId: 't-1', teacherName: '—', createdAt: '2026-01-01', endedAt: null },
    ]);
    expect(result.teachers).toEqual([
      { id: 'p1', name: 'Jan' },
      { id: 'p2', name: 'k@x.pl' },
      { id: 'p3', name: '—' },
    ]);
  });

  it('leaves the student out of the teachers they could be given to', async () => {
    const { db } = fakeDb({
      teacher_student_links: [{ data: [] }],
      profiles: [
        {
          data: [
            { id: S, full_name: 'Self', email: null },
            { id: 'p1', full_name: 'Other', email: null },
          ],
        },
      ],
    });
    expect((await getStudentCollaborations(db, S)).teachers).toEqual([{ id: 'p1', name: 'Other' }]);
  });

  it('asks for the student own links newest first, and active teachers by name, capped at 200', async () => {
    const { db, calls } = fakeDb({
      teacher_student_links: [{ data: [] }],
      profiles: [{ data: [] }],
    });
    await getStudentCollaborations(db, S);
    const links = calls.teacher_student_links[0];
    expect(links).toContainEqual({ method: 'eq', args: ['student_id', S] });
    expect(links).toContainEqual({ method: 'order', args: ['created_at', { ascending: false }] });
    const teachers = calls.profiles[0];
    expect(teachers).toContainEqual({ method: 'eq', args: ['is_teacher', true] });
    expect(teachers).toContainEqual({ method: 'eq', args: ['is_active', true] });
    expect(teachers).toContainEqual({ method: 'is', args: ['deleted_at', null] });
    expect(teachers).toContainEqual({ method: 'order', args: ['full_name'] });
    expect(teachers).toContainEqual({ method: 'limit', args: [200] });
  });

  it('returns empty lists when there is nothing', async () => {
    const { db } = fakeDb({ teacher_student_links: [{ data: null }], profiles: [{ data: null }] });
    expect(await getStudentCollaborations(db, S)).toEqual({
      links: [],
      teachers: [],
      loadFailed: false,
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('fails visible: errors give empty lists, loadFailed and a log line, no DB text returned', async () => {
    const { db } = fakeDb({
      teacher_student_links: [{ data: null, error: { message: 'links down' } }],
      profiles: [{ data: null, error: { message: 'profiles down' } }],
    });
    const result = await getStudentCollaborations(db, S);
    expect(result).toEqual({ links: [], teachers: [], loadFailed: true });
    expect(logError).toHaveBeenCalledWith('Could not read the student links', {
      error: 'links down',
    });
    expect(logError).toHaveBeenCalledWith('Could not read the teachers', {
      error: 'profiles down',
    });
  });

  it.each([
    ['links', { error: { message: 'x' }, data: null }, { data: [] }],
    ['teachers', { data: [] }, { error: { message: 'x' }, data: null }],
  ])('flags loadFailed when only the %s read fails', async (_name, links, profiles) => {
    const { db } = fakeDb({ teacher_student_links: [links], profiles: [profiles] });
    expect((await getStudentCollaborations(db, S)).loadFailed).toBe(true);
  });
});
