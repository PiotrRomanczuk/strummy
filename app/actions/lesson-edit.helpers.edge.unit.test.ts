import { resolveStudent } from './lesson-edit.helpers';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { logger } from '@/lib/logger';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn(() => ({})) }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('@/lib/services/import-utils', () => ({ createShadowStudent: jest.fn() }));
jest.mock('@/lib/services/shadow-profile', () => ({ linkNewShadowOrRollBack: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  (findProfileByEmail as jest.Mock).mockResolvedValue(null);
  (createShadowStudent as jest.Mock).mockResolvedValue({ success: true, profileId: 'new' });
});

describe('resolveStudent: nothing selected', () => {
  it.each([
    ['both missing', undefined, undefined],
    ['empty strings', '', ''],
    ['only spaces and a newline', undefined, '  \n '],
  ])('asks for a student when %s, without touching the database', async (_label, id, email) => {
    await expect(resolveStudent(id, email)).resolves.toEqual({
      ok: false,
      error: 'Select a student or enter an email',
    });
    expect(findProfileByEmail).not.toHaveBeenCalled();
    expect(createShadowStudent).not.toHaveBeenCalled();
  });

  it('prefers an explicit id over an e-mail and does not look the e-mail up', async () => {
    await expect(resolveStudent('s-1', 'other@example.com')).resolves.toEqual({
      ok: true,
      studentId: 's-1',
    });
    expect(findProfileByEmail).not.toHaveBeenCalled();
  });
});

describe('resolveStudent: e-mail matches', () => {
  it('looks the address up normalised and reuses a student, never creating a second one', async () => {
    (findProfileByEmail as jest.Mock).mockResolvedValue({
      id: 'ada',
      is_student: true,
      is_parent: false,
    });
    await expect(resolveStudent(undefined, '  ADA@Example.COM ')).resolves.toEqual({
      ok: true,
      studentId: 'ada',
    });
    expect((findProfileByEmail as jest.Mock).mock.calls[0][1]).toBe('ada@example.com');
    expect(createShadowStudent).not.toHaveBeenCalled();
  });

  it.each([
    ['a parent', { id: 'mum', is_student: false, is_parent: true }],
    ['a staff account', { id: 'staff', is_student: null, is_parent: null }],
  ])('refuses an address that belongs to %s and marks it ambiguous', async (_label, match) => {
    (findProfileByEmail as jest.Mock).mockResolvedValue(match);
    await expect(resolveStudent(undefined, 'x@example.com')).resolves.toMatchObject({
      ok: false,
      ambiguous: true,
    });
    expect(createShadowStudent).not.toHaveBeenCalled();
  });

  it('answers a generic error, without the address, when the lookup throws', async () => {
    (findProfileByEmail as jest.Mock).mockRejectedValue(
      new Error('Profile lookup by email failed: ada@example.com')
    );
    const result = await resolveStudent(undefined, 'ada@example.com');
    expect(result).toEqual({
      ok: false,
      error: 'Could not look up the student — try again',
      serverError: true,
    });
    expect(createShadowStudent).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('resolveStudent: new shadow student names', () => {
  it.each([
    ['first.last', 'anna.maria-kowalska@example.com', 'anna', 'maria kowalska'],
    ['one word', 'jan@example.com', 'jan', ''],
    ['a leading dot', '.emma@example.com', 'New', 'emma'],
    ['only separators', '___@example.com', 'New', ''],
    ['repeated separators', 'a..b@example.com', 'a', 'b'],
    ['upper case and spaces around', '  Jan.Nowak@Example.com ', 'jan', 'nowak'],
  ])('names the student from a local part with %s', async (_label, email, first, last) => {
    await resolveStudent(undefined, email);
    expect(createShadowStudent).toHaveBeenCalledWith(
      email.trim().toLowerCase(),
      first,
      last,
      expect.anything()
    );
  });

  it.each([
    [
      'a failure with a database message',
      { success: false, error: 'duplicate key' },
      'Could not create student',
    ],
    ['a failure with no message', { success: false }, 'Could not create student'],
    ['a success with no profile id', { success: true }, 'Could not create student'],
  ])('reports %s', async (_label, created, error) => {
    (createShadowStudent as jest.Mock).mockResolvedValue(created);
    await expect(resolveStudent(undefined, 'new@example.com')).resolves.toEqual({
      ok: false,
      error,
      serverError: true,
    });
  });
});
