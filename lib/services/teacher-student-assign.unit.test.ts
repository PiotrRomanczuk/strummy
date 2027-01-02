/**
 * Failed reads and writes, and how rows turn into names: what the real database
 * cannot be made to do on demand. Who is refused, the link that is written and
 * which links and teachers are listed: app/actions/teacher-student-links.assign.rls.test.ts.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

jest.mock('server-only', () => ({}));
const logError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...a: unknown[]) => logError(...a), info: jest.fn() }),
}));

import { getStudentCollaborations, insertTeacherStudentLink } from './teacher-student-assign';

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

/** A chainable, awaitable stand-in for one PostgREST query. */
function query(result: Result) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'is', 'order', 'limit', 'maybeSingle', 'insert']) {
    chain[method] = () => chain;
  }
  chain.then = (resolve: (r: Result) => unknown) => resolve({ data: null, error: null, ...result });
  return chain;
}

/** Hand-built client: results are handed out per table, in call order; any other query throws. */
function fakeDb(plan: Record<string, Result[]>) {
  const from = (table: string) => {
    const next = plan[table]?.shift();
    if (!next) throw new Error(`unexpected query on ${table}`);
    return query(next);
  };
  return { from } as unknown as SupabaseClient<Database>;
}

const T = 'teacher-1';
const S = 'student-1';
const okTeacher: Result = { data: { is_teacher: true, is_active: true, deleted_at: null } };
const okStudent: Result = {
  data: { is_student: true, deleted_at: null, deletion_requested_at: null },
};

beforeEach(() => logError.mockClear());

describe('insertTeacherStudentLink', () => {
  it('answers failed when the teacher lookup errors', async () => {
    const db = fakeDb({ profiles: [{ error: { message: 'boom' } }, okStudent] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'failed' });
  });

  it('answers failed when the student lookup errors', async () => {
    const db = fakeDb({ profiles: [okTeacher, { error: { message: 'boom' } }] });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ refusal: 'failed' });
  });

  it('answers already_active for a repeat and does not log it as an error', async () => {
    const db = fakeDb({
      profiles: [okTeacher, okStudent],
      teacher_student_links: [{ error: { message: 'dup', code: '23505' } }],
    });
    expect(await insertTeacherStudentLink(db, T, S)).toEqual({ status: 'already_active' });
    expect(logError).not.toHaveBeenCalled();
  });

  it('maps any other database error to failed and logs it', async () => {
    const db = fakeDb({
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
    const db = fakeDb({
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

  it('returns empty lists when there is nothing', async () => {
    const db = fakeDb({ teacher_student_links: [{ data: null }], profiles: [{ data: null }] });
    expect(await getStudentCollaborations(db, S)).toEqual({
      links: [],
      teachers: [],
      loadFailed: false,
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('fails visible: errors give empty lists, loadFailed and a log line, no DB text returned', async () => {
    const db = fakeDb({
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
    const db = fakeDb({ teacher_student_links: [links], profiles: [profiles] });
    expect((await getStudentCollaborations(db, S)).loadFailed).toBe(true);
  });
});
