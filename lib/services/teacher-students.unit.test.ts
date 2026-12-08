import type { SupabaseClient } from '@supabase/supabase-js';

import {
  endTeacherStudentLink,
  getTeacherStudentIds,
  hasActiveTeacherStudentLink,
  linkStudentToTeacher,
} from './teacher-students';

/** A chainable query mock: every filter returns itself; awaiting it yields `result`. */
const chain = (result: unknown) => {
  const calls: Array<[string, unknown[]]> = [];
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is', 'update']) {
    q[m] = (...args: unknown[]) => {
      calls.push([m, args]);
      return q;
    };
  }
  q.maybeSingle = () => Promise.resolve(result);
  q.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return { q, calls };
};

const clientWith = (result: unknown) => {
  const { q, calls } = chain(result);
  const from = jest.fn(() => q);
  return { db: { from } as unknown as SupabaseClient, from, calls };
};

describe('teacher-students', () => {
  it('reads own students from the teacher_students view, deduped', async () => {
    const { db, from, calls } = clientWith({
      data: [{ student_id: 'a' }, { student_id: 'b' }, { student_id: 'a' }],
    });
    await expect(getTeacherStudentIds(db, 't1')).resolves.toEqual(['a', 'b']);
    expect(from).toHaveBeenCalledWith('teacher_students');
    expect(calls).toContainEqual(['eq', ['teacher_id', 't1']]);
  });

  it('links a student through the ensure_teacher_student_link RPC', async () => {
    const rpc = jest.fn(() => Promise.resolve({ error: null }));
    const res = await linkStudentToTeacher({ rpc } as unknown as SupabaseClient, 't1', 's1');
    expect(res.error).toBeNull();
    expect(rpc).toHaveBeenCalledWith('ensure_teacher_student_link', {
      p_teacher_id: 't1',
      p_student_id: 's1',
      p_source: 'created',
    });
  });

  it('reports an RPC error', async () => {
    const rpc = jest.fn(() => Promise.resolve({ error: { message: 'denied' } }));
    const res = await linkStudentToTeacher({ rpc } as unknown as SupabaseClient, 't1', 's1');
    expect(res.error).toBe('denied');
  });

  it('ends only the active link of that pair', async () => {
    const { db, from, calls } = clientWith({ data: [{ id: 'l1' }], error: null });
    await expect(endTeacherStudentLink(db, 't1', 's1')).resolves.toEqual({ ended: 1, error: null });
    expect(from).toHaveBeenCalledWith('teacher_student_links');
    expect(calls).toContainEqual(['eq', ['teacher_id', 't1']]);
    expect(calls).toContainEqual(['eq', ['student_id', 's1']]);
    expect(calls).toContainEqual(['is', ['ended_at', null]]);
  });

  it('returns 0 ended and the error when RLS refuses', async () => {
    const { db } = clientWith({ data: null, error: { message: 'rls' } });
    await expect(endTeacherStudentLink(db, 't1', 's1')).resolves.toEqual({
      ended: 0,
      error: 'rls',
    });
  });

  it('answers whether the pair is actively linked through teacher_teaches_student', async () => {
    const answer = (data: unknown) => {
      const rpc = jest.fn(() => Promise.resolve({ data, error: null }));
      return { rpc, db: { rpc } as unknown as SupabaseClient };
    };
    const yes = answer(true);
    await expect(hasActiveTeacherStudentLink(yes.db, 't1', 's1')).resolves.toBe(true);
    expect(yes.rpc).toHaveBeenCalledWith('teacher_teaches_student', {
      _teacher_id: 't1',
      _student_id: 's1',
    });
    await expect(hasActiveTeacherStudentLink(answer(false).db, 't1', 's1')).resolves.toBe(false);
  });
});
