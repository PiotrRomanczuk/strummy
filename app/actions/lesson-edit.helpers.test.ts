/**
 * Which student a lesson form means: the one picked, or the one behind a typed
 * e-mail. The lookup and the writes are replaced here; they run for real in
 * __tests__/lesson-edit.rls.test.ts.
 *
 * @see app/actions/lesson-edit.helpers.ts
 */
import { resolveStudent } from './lesson-edit.helpers';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { linkNewShadowOrRollBack } from '@/lib/services/shadow-profile';
import { logger } from '@/lib/logger';

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('@/lib/services/import-utils', () => ({ createShadowStudent: jest.fn() }));
jest.mock('@/lib/services/shadow-profile', () => ({ linkNewShadowOrRollBack: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));

const lookup = findProfileByEmail as jest.Mock;
const createShadow = createShadowStudent as jest.Mock;
const link = linkNewShadowOrRollBack as jest.Mock;

const NOT_CREATED = { ok: false, error: 'Could not create student', serverError: true };

beforeEach(() => {
  jest.clearAllMocks();
  lookup.mockResolvedValue(null);
  createShadow.mockResolvedValue({ success: true, profileId: 'new' });
  link.mockResolvedValue(true);
});

describe('resolveStudent: nothing to look up', () => {
  it('takes the picked student and ignores a typed e-mail', async () => {
    await expect(resolveStudent('s-1', 'other@example.com')).resolves.toEqual({
      ok: true,
      studentId: 's-1',
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing was sent', undefined, undefined],
    ['both are empty', '', ''],
    ['the e-mail is only spaces and a newline', undefined, '  \n '],
  ])('asks for a student when %s', async (_label, id, email) => {
    await expect(resolveStudent(id, email)).resolves.toEqual({
      ok: false,
      error: 'Select a student or enter an email',
    });
    expect(lookup).not.toHaveBeenCalled();
    expect(createShadow).not.toHaveBeenCalled();
  });
});

describe('resolveStudent: the e-mail is known', () => {
  it('reuses the student, whatever the case and spaces, and links nobody', async () => {
    lookup.mockResolvedValue({ id: 'ada', is_student: true, is_parent: false });
    await expect(resolveStudent(undefined, '  ADA@Example.COM ', 'teacher')).resolves.toEqual({
      ok: true,
      studentId: 'ada',
    });
    expect(lookup).toHaveBeenCalledWith(expect.anything(), 'ada@example.com');
    expect(createShadow).not.toHaveBeenCalled();
    expect(link).not.toHaveBeenCalled();
  });

  it.each([
    ['a parent', { id: 'mum', is_student: false, is_parent: true }],
    ['a staff account', { id: 'staff', is_student: null, is_parent: null }],
  ])('refuses the address of %s', async (_label, match) => {
    lookup.mockResolvedValue(match);
    await expect(resolveStudent(undefined, 'x@example.com')).resolves.toEqual({
      ok: false,
      ambiguous: true,
      error: 'That email belongs to an account that is not a student — pick the student instead.',
    });
    expect(createShadow).not.toHaveBeenCalled();
  });

  it('logs a failed lookup, answers with fixed text and creates nobody', async () => {
    lookup.mockRejectedValue(new Error('Profile lookup by email failed: ada@example.com'));
    await expect(resolveStudent(undefined, 'ada@example.com')).resolves.toEqual({
      ok: false,
      error: 'Could not look up the student — try again',
      serverError: true,
    });
    expect(createShadow).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('resolveStudent: the e-mail is new', () => {
  it.each([
    ['several words', 'anna.maria-kowalska@example.com', 'anna', 'maria kowalska'],
    ['one word', 'jan@example.com', 'jan', ''],
    ['a leading dot', '.emma@example.com', 'New', 'emma'],
    ['only separators', '___@example.com', 'New', ''],
    ['repeated separators', 'a..b@example.com', 'a', 'b'],
    ['upper case and spaces around', '  Jan.Nowak@Example.com ', 'jan', 'nowak'],
  ])('names the new student after an address with %s', async (_label, email, first, last) => {
    await expect(resolveStudent(undefined, email)).resolves.toEqual({ ok: true, studentId: 'new' });
    expect(createShadow).toHaveBeenCalledWith(
      email.trim().toLowerCase(),
      first,
      last,
      expect.anything()
    );
    // No teacher was named, so nobody is linked.
    expect(link).not.toHaveBeenCalled();
  });

  it.each([
    ['fails with a database message', { success: false, error: 'duplicate key' }],
    ['fails without a message', { success: false }],
    ['answers without a profile id', { success: true }],
  ])('answers with fixed text when creating the student %s', async (_label, created) => {
    createShadow.mockResolvedValue(created);
    await expect(resolveStudent(undefined, 'new@example.com', 'teacher')).resolves.toEqual(
      NOT_CREATED
    );
    expect(link).not.toHaveBeenCalled();
  });

  it("links a teacher's new student to that teacher", async () => {
    await expect(resolveStudent(undefined, 'new@example.com', 'teacher')).resolves.toEqual({
      ok: true,
      studentId: 'new',
    });
    expect(link).toHaveBeenCalledWith(expect.anything(), 'teacher', 'new');
  });

  it('refuses when the new student could not be linked', async () => {
    link.mockResolvedValue(false);
    await expect(resolveStudent(undefined, 'new@example.com', 'teacher')).resolves.toEqual(
      NOT_CREATED
    );
  });
});
