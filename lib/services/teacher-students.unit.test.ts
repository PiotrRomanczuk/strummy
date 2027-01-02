/**
 * What the answers of the database become. The relation itself, on the real
 * one: `lib/access/teacher-student-check.rls.test.ts` (linking, reading) and
 * `app/actions/teacher-student-links*.rls.test.ts` (ending).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  endTeacherStudentLink,
  getTeacherStudentIds,
  linkStudentToTeacher,
} from './teacher-students';

/** Every filter returns the same query; awaiting it yields `answer`. */
const clientAnswering = (answer: unknown) => {
  const query: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => resolve(answer),
  };
  for (const method of ['select', 'eq', 'is', 'update']) query[method] = () => query;
  return { from: () => query, rpc: async () => answer } as unknown as SupabaseClient;
};

describe('teacher-students', () => {
  it('names each own student once', async () => {
    const rows = [{ student_id: 'a' }, { student_id: 'b' }, { student_id: 'a' }];
    await expect(getTeacherStudentIds(clientAnswering({ data: rows }), 't1')).resolves.toEqual([
      'a',
      'b',
    ]);
  });

  it('reports that a student could not be linked', async () => {
    const client = clientAnswering({ error: { message: 'denied' } });
    await expect(linkStudentToTeacher(client, 't1', 's1')).resolves.toEqual({ error: 'denied' });
  });

  it('returns 0 ended and the error when the database refuses', async () => {
    const client = clientAnswering({ data: null, error: { message: 'rls' } });
    await expect(endTeacherStudentLink(client, 't1', 's1')).resolves.toEqual({
      ended: 0,
      error: 'rls',
    });
  });
});
