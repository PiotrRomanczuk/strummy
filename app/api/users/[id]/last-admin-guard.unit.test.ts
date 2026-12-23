/**
 * @jest-environment node
 *
 * How PUT/DELETE /api/users/[id] answer the last active admin (OpenProject
 * #4086). The database decision itself is tested on the real database in
 * lib/testing/rls/__tests__/last-active-admin.rls.test.ts.
 */
import { PG_LAST_ACTIVE_ADMIN } from '@/lib/api/pg-error-codes';
import { LAST_ACTIVE_ADMIN, removesAdmin } from '@/lib/auth/last-active-admin';
import { keepAnActiveAdmin, LAST_ADMIN_REFUSED } from './last-admin-guard';

type Outcome = { data: { id: string } | null; error: unknown };
type Saved = Awaited<ReturnType<typeof keepAnActiveAdmin<{ id: string } | null>>>;

const saved = (data: { id: string }): Saved => ({ data, error: null, status: 200 });
const SAVE_FAILED: Saved = { data: null, error: 'Could not save the profile', status: 500 };

/** A save that runs the update the way saveWithAccountBan does: 200 or a fixed 500. */
const saveLike = jest.fn(async (update: () => PromiseLike<Outcome>): Promise<Saved> => {
  const { data, error } = await update();
  return error ? SAVE_FAILED : saved(data as { id: string });
});

const run = (outcome: Outcome, check = { removesAdmin: true, isOnlyAdmin: async () => false }) => {
  const update = jest.fn(async () => outcome);
  return { update, result: keepAnActiveAdmin(check, update, saveLike) };
};

beforeEach(() => saveLike.mockClear());

describe('keepAnActiveAdmin', () => {
  it('answers 409 with fixed text when the database refuses the last admin', async () => {
    const { result } = await run({
      data: null,
      error: { code: PG_LAST_ACTIVE_ADMIN, message: 'last_active_admin: database text' },
    });
    expect(await result).toEqual({ data: null, error: LAST_ACTIVE_ADMIN, status: 409 });
    expect(JSON.stringify(await result)).not.toContain('database text');
  });

  it('refuses before saving when the target is the only active admin', async () => {
    const { update, result } = run(
      { data: { id: 'x' }, error: null },
      { removesAdmin: true, isOnlyAdmin: async () => true }
    );
    expect(await result).toBe(LAST_ADMIN_REFUSED);
    expect(saveLike).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('does not ask who the admins are for a change that keeps the role', async () => {
    const isOnlyAdmin = jest.fn(async () => true);
    const { result } = run(
      { data: { id: 'x' }, error: null },
      { removesAdmin: false, isOnlyAdmin }
    );
    expect(await result).toEqual(saved({ id: 'x' }));
    expect(isOnlyAdmin).not.toHaveBeenCalled();
  });

  it('passes a successful save and any other failure through unchanged', async () => {
    expect(await run({ data: { id: 'x' }, error: null }).result).toEqual(saved({ id: 'x' }));
    expect(await run({ data: null, error: { code: '23514' } }).result).toBe(SAVE_FAILED);
  });
});

describe('removesAdmin', () => {
  it.each([
    [{ isAdmin: false }, true],
    [{ isActive: false }, true],
    [{ isAdmin: false, isTeacher: false, isStudent: false, isParent: false }, true],
    [{ isAdmin: true, isActive: true }, false],
    [{ full_name: 'New name' }, false],
  ])('%j → %s', (change, expected) => {
    expect(removesAdmin(change)).toBe(expected);
  });
});
