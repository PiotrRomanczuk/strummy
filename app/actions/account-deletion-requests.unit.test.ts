const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));
const mockRevalidate = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidate(p) }));
const mockAnonymize = jest.fn();
jest.mock('@/lib/services/account-anonymize', () => ({
  anonymizeProfile: (...args: unknown[]) => mockAnonymize(...args),
}));
const mockSave = jest.fn();
jest.mock('@/lib/services/account-deletion-outcome', () => ({
  saveChecklist: (...args: unknown[]) => mockSave(...args),
}));
// The real createAdminClient runs (jest.setup.js gives it a dummy address and
// key); anonymizeProfile and saveChecklist are the fakes, so nothing is sent
// anywhere, and the session client factory is passed, never called.

import { carryOutDeletionRequest, updateDeletionChecklist } from './account-deletion-requests';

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
const OUTCOME = {
  profileId: ID,
  carriedOutByName: null,
  carriedOutAt: '2026-12-23T10:00:00Z',
  lessonsCancelled: 2,
  externalCopies: {
    avatarUrl: null,
    calendarEventIds: ['ev1'],
    calcomBookingIds: [],
    infaktClientId: null,
    transcriptExternalIds: [],
    driveFileIds: [],
  },
  checkedItems: [],
  finishedAt: null,
};
const done = { status: 'anonymized', outcome: OUTCOME };

beforeEach(() => {
  jest.clearAllMocks();
  mockRoles.mockResolvedValue(caller());
  mockAnonymize.mockResolvedValue({ result: done });
});

describe('carryOutDeletionRequest', () => {
  it('carries out the request for an admin and refreshes the lists', async () => {
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ result: done });
    expect(mockAnonymize).toHaveBeenCalledWith(expect.anything(), ID, 'p');
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users/deletion-requests');
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users');
  });

  it('passes already_anonymized through as a result', async () => {
    const again = { status: 'already_anonymized', outcome: OUTCOME };
    mockAnonymize.mockResolvedValue({ result: again });
    await expect(carryOutDeletionRequest({ profileId: ID })).resolves.toEqual({ result: again });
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

describe('updateDeletionChecklist', () => {
  const tick = { kind: 'tick', key: 'calendar', isChecked: true };
  const input = { profileId: ID, change: tick };
  const finish = { profileId: ID, change: { kind: 'finish' } };

  beforeEach(() => mockSave.mockResolvedValue({ outcome: OUTCOME }));

  it("sends ONE change to the admin's own session and refreshes the list's record", async () => {
    await expect(updateDeletionChecklist(input)).resolves.toEqual({ outcome: OUTCOME });
    expect(mockSave).toHaveBeenCalledWith(expect.any(Function), ID, tick);
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users/deletion-requests');
  });

  it('finishes with no list of ticks from the screen', async () => {
    await updateDeletionChecklist(finish);
    expect(mockSave).toHaveBeenCalledWith(expect.any(Function), ID, { kind: 'finish' });
    expect(mockRevalidate).toHaveBeenCalledWith('/dashboard/users/deletion-requests');
  });

  it('passes a refusal through and refreshes nothing', async () => {
    mockSave.mockResolvedValue({ error: 'not_complete' });
    await expect(updateDeletionChecklist(finish)).resolves.toEqual({ error: 'not_complete' });
    expect(mockRevalidate).not.toHaveBeenCalled();
  });

  it.each([
    ['anonymous', { user: null, profileId: null }, 'unauthorized'],
    ['a teacher', { isAdmin: false, isTeacher: true }, 'forbidden'],
  ])('refuses %s before touching the database', async (_who, over, key) => {
    mockRoles.mockResolvedValue(caller(over));
    await expect(updateDeletionChecklist(input)).resolves.toEqual({ error: key });
    expect(mockSave).not.toHaveBeenCalled();
  });

  it.each([
    [{ profileId: ID, change: { ...tick, key: 'nonsense' } }],
    [{ profileId: ID, change: { ...tick, isChecked: 'yes' } }],
    [{ profileId: ID, change: { kind: 'other' } }],
    [{ profileId: ID, checked: ['calendar'], finish: false }],
    [{ change: tick }],
  ])('rejects bad input %p', async (bad) => {
    await expect(updateDeletionChecklist(bad)).resolves.toEqual({ error: 'invalid' });
    expect(mockRoles).not.toHaveBeenCalled();
  });
});
