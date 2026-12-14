/**
 * @jest-environment node
 *
 * Role and test-account guards, input validation and result mapping of the
 * prompt-template actions. The database client is faked at `@supabase/ssr`
 * (same seam as teacher-leads.test.ts); the schema itself is exercised by the
 * rows the fake receives.
 */
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@supabase/ssr';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';

import { createPromptTemplate, getPromptTemplates, updatePromptTemplate } from './prompts';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() }),
  logger: { error: jest.fn() },
}));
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

const session = getUserWithRolesSSR as jest.Mock;
const asAdmin = (extra = {}) =>
  session.mockResolvedValue({
    user: { id: 'u1' },
    profileId: 'p1',
    isAdmin: true,
    isDevelopment: false,
    ...extra,
  });
const asTeacher = () =>
  session.mockResolvedValue({ user: { id: 'u2' }, isAdmin: false, isDevelopment: false });

const ROW = { id: 'new1', name: 'Plan', category: 'custom', prompt_template: 'Treść' };
const VALID = {
  name: ' Plan ',
  category: 'custom',
  description: '',
  prompt_template: 'Treść',
} as const;

function fakeClient() {
  const order2 = jest.fn();
  const order1 = jest.fn(() => ({ order: order2 }));
  const select = jest.fn(() => ({ order: order1 }));
  const eq = jest.fn();
  const update = jest.fn(() => ({ eq }));
  const single = jest.fn();
  const insertSelect = jest.fn(() => ({ single }));
  const insert = jest.fn(() => ({ select: insertSelect }));
  const from = jest.fn(() => ({ select, update, insert }));
  (createServerClient as jest.Mock).mockReturnValue({ from });
  return { from, order2, eq, update, insert, single };
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.DEMO_WRITES_ENABLED;
});

describe('getPromptTemplates', () => {
  it('returns nothing to a non-admin without querying', async () => {
    asTeacher();
    await expect(getPromptTemplates()).resolves.toEqual([]);
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it('returns the rows for an admin and [] when the query fails', async () => {
    asAdmin();
    const db = fakeClient();
    db.order2.mockResolvedValueOnce({ data: [ROW], error: null });
    await expect(getPromptTemplates()).resolves.toEqual([ROW]);
    db.order2.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    await expect(getPromptTemplates()).resolves.toEqual([]);
  });
});

describe('updatePromptTemplate', () => {
  it('refuses a non-admin and a test account', async () => {
    asTeacher();
    await expect(updatePromptTemplate('x', { prompt_template: 'a' })).resolves.toEqual({
      error: 'Unauthorized. Admin only.',
    });
    asAdmin({ isDevelopment: true });
    await expect(updatePromptTemplate('x', { prompt_template: 'a' })).resolves.toEqual({
      error: TEST_ACCOUNT_MUTATION_ERROR,
    });
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it('updates, revalidates, and maps a database error', async () => {
    asAdmin();
    const db = fakeClient();
    db.eq.mockResolvedValueOnce({ error: null });
    await expect(updatePromptTemplate('x', { prompt_template: 'a' })).resolves.toEqual({
      success: true,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/admin/prompts');
    db.eq.mockResolvedValueOnce({ error: { message: 'nope' } });
    await expect(updatePromptTemplate('x', { prompt_template: 'a' })).resolves.toEqual({
      error: 'Could not update prompt template.',
    });
  });
});

describe('createPromptTemplate', () => {
  it('refuses a non-admin, a missing user and a test account before any write', async () => {
    asTeacher();
    await expect(createPromptTemplate(VALID)).resolves.toEqual({
      error: 'Unauthorized. Admin only.',
    });
    session.mockResolvedValue({ user: null, isAdmin: true, isDevelopment: false });
    await expect(createPromptTemplate(VALID)).resolves.toMatchObject({ error: expect.any(String) });
    asAdmin({ isDevelopment: true });
    await expect(createPromptTemplate(VALID)).resolves.toEqual({
      error: TEST_ACCOUNT_MUTATION_ERROR,
    });
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it('rejects input the schema refuses', async () => {
    asAdmin();
    const db = fakeClient();
    await expect(createPromptTemplate({ ...VALID, name: '  ' })).resolves.toEqual({
      error: 'Invalid prompt template.',
    });
    await expect(
      createPromptTemplate({ ...VALID, category: 'nope' as unknown as 'custom' })
    ).resolves.toEqual({ error: 'Invalid prompt template.' });
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('inserts the trimmed row owned by the admin profile and returns it', async () => {
    asAdmin();
    const db = fakeClient();
    db.single.mockResolvedValueOnce({ data: ROW, error: null });
    await expect(createPromptTemplate(VALID)).resolves.toEqual({ success: true, prompt: ROW });
    expect(db.insert).toHaveBeenCalledWith({
      name: 'Plan',
      category: 'custom',
      description: null,
      prompt_template: 'Treść',
      created_by: 'p1',
    });
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard/admin/prompts');
  });

  it('maps a database error and an empty insert result', async () => {
    asAdmin();
    const db = fakeClient();
    db.single.mockResolvedValueOnce({ data: null, error: { message: 'dup' } });
    // The database text stays in the log; the client gets a fixed message.
    await expect(createPromptTemplate(VALID)).resolves.toEqual({
      error: 'Could not create prompt template.',
    });
    db.single.mockResolvedValueOnce({ data: null, error: null });
    await expect(createPromptTemplate(VALID)).resolves.toEqual({
      error: 'Could not create prompt template.',
    });
  });
});
