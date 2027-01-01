/**
 * The decision table of `resolveSyncStudent`; lookup, relation and shadow
 * profile are faked. The same paths run on the dev stack in
 * calendar-actions.rls.test.ts.
 */
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { createShadowUser } from './actions';
import {
  canSyncCalendar,
  hasAddress,
  resolveSyncStudent,
  syncWindow,
  SYNC_REFUSED,
} from './calendar-sync.helpers';

jest.mock('@/lib/access/teacher-student-check', () => ({ mayTeachStudentAs: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));
jest.mock('./actions', () => ({ createShadowUser: jest.fn() }));

const admin = {} as Parameters<typeof resolveSyncStudent>[0];
const teacher = { profileId: 'teacher-1', isAdmin: false, isTeacher: true };
const student = { profileId: 'student-1', isAdmin: false, isTeacher: false };
const email = 'student@example.com';
const lookup = findProfileByEmail as jest.Mock;
const relation = mayTeachStudentAs as jest.Mock;
const shadow = createShadowUser as jest.Mock;

beforeEach(() => {
  lookup.mockResolvedValue({ id: 'student-1', is_student: true, is_parent: false });
  relation.mockResolvedValue(true);
  shadow.mockResolvedValue({ success: true, userId: 'shadow-1' });
});

it.each([
  [teacher, true],
  [{ profileId: 'admin-1', isAdmin: true, isTeacher: false }, true],
  [student, false],
  [{ profileId: '', isAdmin: false, isTeacher: true }, false],
])('canSyncCalendar(%o) → %s', (caller, expected) => {
  expect(canSyncCalendar(caller)).toBe(expected);
});

it('refuses a caller who is neither teacher nor admin before any lookup', async () => {
  await expect(resolveSyncStudent(admin, student, email)).resolves.toEqual({ error: SYNC_REFUSED });
  expect(lookup).not.toHaveBeenCalled();
});

it('returns a student the teacher may teach, asked with the service-role client', async () => {
  await expect(resolveSyncStudent(admin, teacher, email)).resolves.toEqual({
    studentId: 'student-1',
  });
  expect(lookup).toHaveBeenCalledWith(admin, email);
  expect(relation).toHaveBeenCalledWith(
    admin,
    { profileId: 'teacher-1', isAdmin: false },
    'student-1'
  );
});

it.each([
  ['a student the teacher may not teach', () => relation.mockResolvedValue(false)],
  [
    'a profile that is not a student',
    () => lookup.mockResolvedValue({ id: 't', is_student: false }),
  ],
])('refuses %s and creates nothing', async (_case, arrange) => {
  arrange();
  await expect(resolveSyncStudent(admin, teacher, email)).resolves.toEqual({ error: SYNC_REFUSED });
  expect(shadow).not.toHaveBeenCalled();
});

it('creates a shadow profile only for an address no profile holds', async () => {
  lookup.mockResolvedValue(null);
  await expect(resolveSyncStudent(admin, teacher, email)).resolves.toEqual({
    studentId: 'shadow-1',
  });
  expect(shadow).toHaveBeenCalledWith(email);
  expect(relation).not.toHaveBeenCalled();
});

it('fails closed when the lookup fails: no shadow profile', async () => {
  lookup.mockRejectedValue(new Error('Profile lookup by email failed: timeout'));
  await expect(resolveSyncStudent(admin, teacher, email)).rejects.toThrow('timeout');
  expect(shadow).not.toHaveBeenCalled();
});

it.each([
  [{ email: 'jan@example.com', invite_email: null }, '  Jan@Example.COM ', true],
  [{ email: null, invite_email: 'jan@example.com' }, 'JAN@example.com', true],
  [{ email: 'jan@example.com', invite_email: 'jk@example.com' }, 'ola@example.com', false],
  [{ email: null, invite_email: null }, 'jan@example.com', false],
  [{ email: '', invite_email: null }, '   ', false],
])('hasAddress(%o, %p) → %s', (profile, address, expected) => {
  expect(hasAddress(profile, address)).toBe(expected);
});

it('syncWindow reads two weeks back and one week ahead', () => {
  expect(syncWindow(new Date('2026-12-06T12:00:00.000Z'))).toEqual({
    timeMin: '2026-11-22T12:00:00.000Z',
    timeMax: '2026-12-13T12:00:00.000Z',
  });
});
