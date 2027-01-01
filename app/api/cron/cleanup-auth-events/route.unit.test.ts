/**
 * Who may run the auth_events cleanup, and what the scheduler hears when it fails.
 * Which rows it deletes: route.rls.test.ts.
 */
import { NextRequest } from 'next/server';

import { createAdminClient } from '@/lib/supabase/admin';

import { GET } from './route';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

const SECRET = 'unit-cron-secret';

const run = (authorization?: string) =>
  GET(
    new NextRequest('http://localhost/api/cron/cleanup-auth-events', {
      headers: authorization ? { authorization } : {},
    })
  );

type Answer = { data: { id: string }[] | null; error: { code: string; message: string } | null };

/** The database answers the delete with this. */
const databaseAnswers = (answer: Answer) => {
  const query = { delete: () => query, lt: () => query, select: async () => answer };
  (createAdminClient as jest.Mock).mockReturnValue({ from: () => query });
};
const databaseFails = (error: Answer['error']) => databaseAnswers({ data: null, error });

describe('GET /api/cron/cleanup-auth-events', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...OLD_ENV, CRON_SECRET: SECRET };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it.each([
    ['without a secret', undefined],
    ['with a wrong secret', 'Bearer wrong'],
  ])('answers 401 %s and does not touch the database', async (_how, authorization) => {
    expect((await run(authorization)).status).toBe(401);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('answers 500 when CRON_SECRET is not configured, whatever the caller sends', async () => {
    delete process.env.CRON_SECRET;

    expect((await run(`Bearer ${SECRET}`)).status).toBe(500);
    expect((await run('Bearer undefined')).status).toBe(500);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it.each([
    ['two rows', [{ id: 'a' }, { id: 'b' }], 2],
    ['no rows', [], 0],
    ['no list', null, 0],
  ])('reports how many rows went (%s)', async (_what, data, deletedCount) => {
    databaseAnswers({ data, error: null });

    const response = await run(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, deletedCount });
  });

  it('skips, and does not fail, when the table is absent', async () => {
    databaseFails({ code: '42P01', message: 'relation "auth_events" does not exist' });

    const response = await run(`Bearer ${SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, skipped: true, deletedCount: 0 });
  });

  it('answers 500 when the delete fails', async () => {
    databaseFails({ code: '08006', message: 'connection failure' });

    const response = await run(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      success: false,
      error: 'Database deletion failed',
    });
  });

  it('answers 500 on an unexpected error, without its text', async () => {
    (createAdminClient as jest.Mock).mockImplementation(() => {
      throw new Error('Connection refused');
    });

    const response = await run(`Bearer ${SECRET}`);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ success: false, error: 'Internal server error' });
  });
});
