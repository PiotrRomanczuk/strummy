import { getStudentParent } from './student-parent-queries';

const mockWarn = jest.fn();

jest.mock('@/lib/logger', () => ({
  logger: { warn: (...a: unknown[]) => mockWarn(...a), error: jest.fn(), info: jest.fn() },
}));

type Result = { data: unknown; error?: { message: string } | null };

let studentResult: Result;
let parentResult: Result;
let rpcResult: Result;
let filters: Array<[string, unknown]>;
let rpcCalls: Array<[string, unknown]>;

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => {
      const chain: Record<string, unknown> = {
        select: (columns: string) => {
          // The student lookup selects parent_* columns, the parent lookup selects the account columns.
          (chain as { isStudent: boolean }).isStudent = columns.startsWith('parent_id');
          return chain;
        },
        eq: (column: string, value: unknown) => {
          filters.push([column, value]);
          return chain;
        },
        maybeSingle: async () =>
          (chain as { isStudent: boolean }).isStudent ? studentResult : parentResult,
      };
      return chain;
    },
    rpc: async (name: string, args: unknown) => {
      rpcCalls.push([name, args]);
      return rpcResult;
    },
  }),
}));

const PARENT_ID = 'parent-1';
const student = (overrides: Record<string, unknown> = {}) => ({
  data: {
    parent_id: PARENT_ID,
    parent_name: 'Anna (formularz)',
    parent_email: 'anna@example.com',
    ...overrides,
  },
});
const parent = (overrides: Record<string, unknown> = {}) => ({
  data: {
    id: PARENT_ID,
    full_name: 'Anna Kowalska',
    email: 'anna.real@example.com',
    invite_email: 'anna.invite@example.com',
    is_shadow: false,
    user_id: 'auth-1',
    ...overrides,
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  filters = [];
  rpcCalls = [];
  studentResult = student();
  parentResult = parent();
  rpcResult = { data: [] };
});

describe('getStudentParent — no linked parent', () => {
  it('keeps the intake suggestions when no parent is linked', async () => {
    studentResult = student({ parent_id: null });
    await expect(getStudentParent('s1')).resolves.toEqual({
      linked: null,
      suggestedName: 'Anna (formularz)',
      suggestedEmail: 'anna@example.com',
    });
    expect(rpcCalls).toEqual([]);
  });

  it('treats an empty parent id like no parent', async () => {
    studentResult = student({ parent_id: '' });
    expect((await getStudentParent('s1')).linked).toBeNull();
  });

  it('gives nulls for a student who does not exist (or is not readable)', async () => {
    studentResult = { data: null };
    await expect(getStudentParent('missing')).resolves.toEqual({
      linked: null,
      suggestedName: null,
      suggestedEmail: null,
    });
  });

  it('gives nulls and logs only the message when the student lookup fails', async () => {
    studentResult = { data: null, error: { message: 'permission denied' } };
    const result = await getStudentParent('s1');
    expect(result.linked).toBeNull();
    expect(mockWarn).toHaveBeenCalledWith(expect.any(String), { error: 'permission denied' });
    expect(JSON.stringify(mockWarn.mock.calls)).not.toContain('@');
  });

  it('keeps the suggestions when the linked parent profile has been removed', async () => {
    parentResult = { data: null };
    const result = await getStudentParent('s1');
    expect(result).toEqual({
      linked: null,
      suggestedName: 'Anna (formularz)',
      suggestedEmail: 'anna@example.com',
    });
  });

  it('keeps null suggestions when the intake form recorded nothing', async () => {
    studentResult = student({ parent_id: null, parent_name: null, parent_email: null });
    const result = await getStudentParent('s1');
    expect(result.suggestedName).toBeNull();
    expect(result.suggestedEmail).toBeNull();
  });
});

describe('getStudentParent — account status', () => {
  it('is "active" when the parent has signed in', async () => {
    rpcResult = { data: [{ profile_id: PARENT_ID }] };
    expect((await getStudentParent('s1')).linked?.status).toBe('active');
  });

  it('is "invited" when the parent has an account but never signed in', async () => {
    rpcResult = { data: [] };
    expect((await getStudentParent('s1')).linked?.status).toBe('invited');
  });

  it('is "not_invited" when there is no account yet', async () => {
    parentResult = parent({ user_id: null, is_shadow: true });
    rpcResult = { data: [] };
    expect((await getStudentParent('s1')).linked?.status).toBe('not_invited');
  });

  it('falls back to account-based status when the sign-in check returns null', async () => {
    rpcResult = { data: null };
    expect((await getStudentParent('s1')).linked?.status).toBe('invited');
    parentResult = parent({ user_id: null });
    expect((await getStudentParent('s1')).linked?.status).toBe('not_invited');
  });

  it('asks the sign-in check about the linked parent only', async () => {
    await getStudentParent('s1');
    expect(rpcCalls).toEqual([['profiles_signed_in', { p_profile_ids: [PARENT_ID] }]]);
    expect(filters).toContainEqual(['id', 's1']);
    expect(filters).toContainEqual(['id', PARENT_ID]);
  });
});

describe('getStudentParent — which address is shown', () => {
  it('shows the real address of a parent with an account', async () => {
    expect((await getStudentParent('s1')).linked?.email).toBe('anna.real@example.com');
  });

  it('shows the invite address of a shadow parent', async () => {
    parentResult = parent({ is_shadow: true, email: null });
    expect((await getStudentParent('s1')).linked?.email).toBe('anna.invite@example.com');
  });

  it('shows no address for a shadow parent without an invite address', async () => {
    parentResult = parent({ is_shadow: true, invite_email: null });
    expect((await getStudentParent('s1')).linked?.email).toBeNull();
  });

  it('keeps a parent name with Polish letters and a null name as they are', async () => {
    parentResult = parent({ full_name: 'Żaneta Łoś' });
    expect((await getStudentParent('s1')).linked?.name).toBe('Żaneta Łoś');
    parentResult = parent({ full_name: null });
    expect((await getStudentParent('s1')).linked?.name).toBeNull();
  });
});
