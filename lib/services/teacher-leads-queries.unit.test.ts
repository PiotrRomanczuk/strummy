/**
 * @jest-environment node
 *
 * Only what the database cannot be made to do: a failed read and an answer
 * without rows. Pages, filter, columns and who may read:
 * teacher-leads-queries.rls.test.ts.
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

/** Every query answers `result`. */
function answerWith(result: Result) {
  const builder: Record<string, unknown> = {
    then: (resolve: (value: Result) => unknown) => resolve(result),
  };
  for (const method of ['select', 'order', 'range', 'eq']) builder[method] = () => builder;
  (createServerClient as jest.Mock).mockReturnValue({ from: () => builder });
}

const PAGE = { from: 0, to: 9, isUnhandledOnly: false };

describe('getTeacherLeads', () => {
  beforeEach(() => jest.clearAllMocks());

  it('treats a missing payload as an empty page', async () => {
    answerWith({ data: null, count: null, error: null });
    await expect(getTeacherLeads(PAGE)).resolves.toEqual({ leads: [], count: 0 });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('returns an empty page and logs when the query fails', async () => {
    answerWith({ data: null, count: null, error: { message: 'boom' } });
    await expect(getTeacherLeads(PAGE)).resolves.toEqual({ leads: [], count: 0 });
    expect(logger.error).toHaveBeenCalledWith('[teacher-leads] list failed', { message: 'boom' });
  });
});
