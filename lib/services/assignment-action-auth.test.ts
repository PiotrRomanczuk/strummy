import { authorizeAction, ACTION_FORBIDDEN, ACTION_UNAUTHORIZED } from '@/lib/auth/action-auth';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { assignmentDenialCode, authorizeAssignmentAction } from './assignment-action-auth';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/auth/action-auth', () => ({
  ...jest.requireActual('@/lib/auth/action-auth'),
  authorizeAction: jest.fn(),
}));

describe('assignmentDenialCode', () => {
  it('maps each refusal to its code', () => {
    expect(assignmentDenialCode(ACTION_UNAUTHORIZED)).toBe('unauthorized');
    expect(assignmentDenialCode(ACTION_FORBIDDEN)).toBe('forbidden');
    expect(assignmentDenialCode(TEST_ACCOUNT_MUTATION_ERROR)).toBe('demo_blocked');
  });
});

describe('authorizeAssignmentAction', () => {
  it('returns the caller when allowed', async () => {
    const caller = { profileId: 'p1' };
    jest.mocked(authorizeAction).mockResolvedValue({ caller } as never);
    await expect(authorizeAssignmentAction({ write: true })).resolves.toEqual({ caller });
  });

  it('returns a code when refused', async () => {
    jest.mocked(authorizeAction).mockResolvedValue({ error: ACTION_FORBIDDEN });
    await expect(authorizeAssignmentAction({ roles: ['teacher'] })).resolves.toEqual({
      error: 'forbidden',
    });
  });
});
