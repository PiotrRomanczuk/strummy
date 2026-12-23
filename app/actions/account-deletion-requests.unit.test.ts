const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));
const mockRevalidate = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidate(p) }));
const mockAnonymize = jest.fn();
jest.mock('@/lib/services/account-anonymize', () => ({
  anonymizeProfile: (...args: unknown[]) => mockAnonymize(...args),
}));
// The real createAdminClient runs (jest.setup.js gives it a dummy address and
// key); anonymizeProfile is the fake, so nothing is sent anywhere.

import { carryOutDeletionRequest } from './account-deletion-requests';

const ID = '11111111-1111-4111-8111-111111111111';
const caller = (over: Record<string, unknown> = {}) => ({
  user: { id: 'u' },
  profileId: 'p',
  isAdmin: true,
  isTeacher: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
  ...over,
});
const done = {
  status: 'anonymized',
  lessonsCancelled: 2,
  externalCopies: {
    avatarUrl: null,
    calendarEventIds: ['ev1'],
    calcomBookingIds: [],
    infaktClientId: null,
    transcriptExternalIds: [],
    driveFileIds: [],
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRoles.mockResolvedValue(caller());
  mockAnonymize.mockResolvedValue({ result: done });
});

describe('carryOutDeletionRequest', () => {
  it('carries out the request for an admin and refreshes the lists', async () => {
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ result: done });
    expect(mockAnonymize).toHaveBeenCalledWith(expect.anything(), ID);
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users/deletion-requests');
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users');
  });

  it('passes already_anonymized through as a result', async () => {
    mockAnonymize.mockResolvedValue({ result: { status: 'already_anonymized' } });
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({
      result: { status: 'already_anonymized' },
    });
  });

  it.each([
    'profile_not_found',
    'teacher_or_admin',
    'not_a_student',
    'no_deletion_request',
    'grace_period_not_over',
    'is_parent',
    'busy',
    'failed',
  ])('returns the key %s and refreshes nothing', async (key) => {
    mockAnonymize.mockResolvedValue({ error: key });
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ error: key });
    expect(mockRevalidate).not.toHaveBeenCalled();
  });

  it.each([
    ['anonymous', { user: null, profileId: null }, 'unauthorized'],
    ['a teacher', { isAdmin: false, isTeacher: true }, 'forbidden'],
    ['a student', { isAdmin: false, isStudent: true }, 'forbidden'],
  ])('refuses %s before touching the database', async (_who, over, key) => {
    mockRoles.mockResolvedValue(caller(over));
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ error: key });
    expect(mockAnonymize).not.toHaveBeenCalled();
  });

  it('refuses a demo admin', async () => {
    const prev = process.env.DEMO_WRITES_ENABLED;
    delete process.env.DEMO_WRITES_ENABLED;
    mockRoles.mockResolvedValue(caller({ isDevelopment: true }));
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ error: 'demo' });
    expect(mockAnonymize).not.toHaveBeenCalled();
    if (prev !== undefined) process.env.DEMO_WRITES_ENABLED = prev;
  });

  it.each([[undefined], [{}], [{ profileId: 'x' }]])('rejects bad input %p', async (input) => {
    await expect(carryOutDeletionRequest(input)).resolves.toEqual({ error: 'invalid' });
    expect(mockRoles).not.toHaveBeenCalled();
  });
});
