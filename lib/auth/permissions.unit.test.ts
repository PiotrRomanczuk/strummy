import { validateMutationPermission } from './permissions';

it.each([
  ['an admin', { isAdmin: true, isTeacher: false }, true],
  ['a teacher', { isAdmin: false, isTeacher: true }, true],
  ['an admin who also teaches', { isAdmin: true, isTeacher: true }, true],
  ['somebody who is neither', { isAdmin: false, isTeacher: false }, false],
  ['roles that are not set', { isAdmin: null }, false],
  ['a caller without a profile', null, false],
])('may %s write songs and lessons: %j gives %s', (_who, profile, allowed) => {
  expect(validateMutationPermission(profile)).toBe(allowed);
});
