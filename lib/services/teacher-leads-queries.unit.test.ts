/**
 * @jest-environment node
 *
 * Query shape and error handling only. What RLS lets an admin or a teacher read
 * runs against the dev stack in lib/testing/rls/__tests__/teacher-leads.rls.test.ts.
 * The client is faked at the @supabase/ssr boundary, not by mocking lib/supabase.
 */
import { logger } from '@/lib/logger';
import { createServerClient } from '@supabase/ssr';

import { getTeacherLeads } from './teacher-leads-queries';

jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));
jest.mock('next/headers', () => ({
  cookies: jest
    .fn()
    .mockResolvedValue({ get: jest.fn(), getAll: jest.fn(() => []), set: jest.fn() }),
}));

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = 'http://localhost:1';
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = 'anon';
});

type Result = { data: unknown; count: number | null; error: { message: string } | null };

/** Chainable, awaitable query builder that records the calls made on it. */
function fakeClient(result: Result) {
  const calls: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown) => resolve(result),
  };
  for (const method of ['select', 'order', 'range', 'eq']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  }
  const from = jest.fn(() => builder);
  (createServerClient as jest.Mock).mockReturnValue({ from });
  return { calls, from };
}

const ROW = { id: 'a', full_name: 'Ann', email: 'a@b.c', status: 'new' };
const PAGE = { from: 0, to: 9, isUnhandledOnly: false };

describe('getTeacherLeads', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns one page, newest first, with the exact count', async () => {
    const { calls, from } = fakeClient({ data: [ROW], count: 7, error: null });
    await expect(getTeacherLeads(PAGE)).resolves.toEqual({ leads: [ROW], count: 7 });
    expect(from).toHaveBeenCalledWith('teacher_leads');
    expect(calls.map(([m]) => m)).toEqual(['select', 'order', 'range']);
    expect(calls[0][1][0]).toBe(
      'id, created_at, full_name, email, phone, preferred_time, locale, source, status'
    );
    expect(calls[1][1]).toEqual(['created_at', { ascending: false }]);
    expect(calls[2][1]).toEqual([0, 9]);
  });

  it('filters to unhandled leads only when asked', async () => {
    const { calls } = fakeClient({ data: [], count: 0, error: null });
    await getTeacherLeads({ from: 10, to: 19, isUnhandledOnly: true });
    expect(calls.at(-1)).toEqual(['eq', ['status', 'new']]);
  });

  it('treats a missing payload as an empty page', async () => {
    fakeClient({ data: null, count: null, error: null });
    await expect(getTeacherLeads(PAGE)).resolves.toEqual({ leads: [], count: 0 });
  });

  it('returns an empty page and logs when the query fails', async () => {
    fakeClient({ data: null, count: null, error: { message: 'boom' } });
    await expect(getTeacherLeads(PAGE)).resolves.toEqual({ leads: [], count: 0 });
    expect(logger.error).toHaveBeenCalledWith('[teacher-leads] list failed', { message: 'boom' });
  });
});
