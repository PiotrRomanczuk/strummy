/** @jest-environment node */
import { isDeactivatedInvitee } from './deactivated-invitee';

const mockError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockError(...args) }),
}));

type Row = { is_active: boolean; deleted_at: string | null };
type Column = 'email' | 'invite_email';

const ACTIVE: Row = { is_active: true, deleted_at: null };
const DEACTIVATED: Row = { is_active: false, deleted_at: '2026-12-24T10:00:00Z' };

const eq = jest.fn();
const admin = { from: () => ({ select: () => ({ eq }) }) } as never;
/** Which profiles hold the address, as their own and as the one they are invited under. */
const holders = (rows: Partial<Record<Column, Row[]>>) =>
  eq.mockImplementation(async (column: Column) => ({ data: rows[column] ?? [], error: null }));

beforeEach(() => jest.clearAllMocks());

describe('isDeactivatedInvitee', () => {
  it.each<[string, Partial<Record<Column, Row[]>>, boolean]>([
    ['nobody holds the address', {}, false],
    ['an active account', { email: [ACTIVE] }, false],
    ['a deactivated account', { email: [DEACTIVATED] }, true],
    ['switched off, not marked deleted', { email: [{ ...DEACTIVATED, deleted_at: null }] }, true],
    ['marked deleted, not switched off', { email: [{ ...DEACTIVATED, is_active: true }] }, true],
    ['an unclaimed active profile', { invite_email: [ACTIVE] }, false],
    ['an unclaimed deactivated profile', { invite_email: [DEACTIVATED] }, true],
    ['siblings on one address, one active', { invite_email: [DEACTIVATED, ACTIVE] }, false],
    [
      'siblings on one address, all deactivated',
      { invite_email: [DEACTIVATED, DEACTIVATED] },
      true,
    ],
    ['the account decides: active', { email: [ACTIVE], invite_email: [DEACTIVATED] }, false],
    ['the account decides: deactivated', { email: [DEACTIVATED], invite_email: [ACTIVE] }, true],
  ])('%s', async (_case, rows, expected) => {
    holders(rows);
    expect(await isDeactivatedInvitee(admin, 'someone@studio.pl')).toBe(expected);
  });

  it('compares the address the way it is stored', async () => {
    holders({});
    await isDeactivatedInvitee(admin, '  Someone@Studio.PL ');
    expect(eq.mock.calls).toEqual([
      ['email', 'someone@studio.pl'],
      ['invite_email', 'someone@studio.pl'],
    ]);
  });

  it.each<Column>(['email', 'invite_email'])(
    'stops the invite when the lookup by %s fails, without the database text',
    async (failing) => {
      eq.mockImplementation(async (column: Column) =>
        column === failing
          ? { data: null, error: { message: 'relation secret_x' } }
          : { data: [], error: null }
      );
      await expect(isDeactivatedInvitee(admin, 'someone@studio.pl')).rejects.toThrow(
        /^Failed to invite user: the address could not be checked$/
      );
      expect(mockError).toHaveBeenCalledTimes(1);
    }
  );
});
