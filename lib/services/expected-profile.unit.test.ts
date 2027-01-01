/**
 * @jest-environment node
 *
 * What happens when the database refuses. What is written and what is taken
 * back, on the real one: `expected-profile.rls.test.ts`.
 */
import { createExpectedProfile, removeExpectedProfile } from './expected-profile';

jest.mock('@/lib/services/profile-email-lookup', () => ({ findProfileByEmail: async () => null }));
const mockError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockError(...args) }),
}));

const refused = { data: null, error: { message: 'secret detail' } };
const from = jest.fn(() => ({
  insert: () => ({ select: () => ({ single: async () => refused }) }),
  delete: () => ({ eq: () => ({ is: async () => refused }) }),
}));
const admin = { from } as never;

beforeEach(() => jest.clearAllMocks());

it('stops the invite when the profile cannot be created, with a fixed text', async () => {
  const teacher = { email: 'new@example.test', fullName: 'New Teacher', role: 'teacher' } as const;
  await expect(createExpectedProfile(admin, teacher)).rejects.toThrow(
    /^Failed to invite user: the profile could not be created$/
  );
});

it('logs a profile that could not be removed', async () => {
  await removeExpectedProfile(admin, 'p1');
  expect(mockError).toHaveBeenCalledWith(expect.any(String), {
    error: refused.error,
    profileId: 'p1',
  });
});

it('removes nothing when no profile was created', async () => {
  await removeExpectedProfile(admin, null);
  expect(from).not.toHaveBeenCalled();
});
