import { initialsOf, rolesOf } from './settings.helpers';

describe('rolesOf', () => {
  it('lists the roles a user has, teacher first', () => {
    expect(rolesOf({ teacher: true, admin: true, student: false, parent: false })).toEqual([
      'teacher',
      'admin',
    ]);
    expect(rolesOf({ teacher: false, admin: false, student: true, parent: false })).toEqual([
      'student',
    ]);
  });

  it('is empty for a profile without a role', () => {
    expect(rolesOf({ teacher: false, admin: false, student: false, parent: false })).toEqual([]);
  });
});

describe('initialsOf', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsOf('Piotr Romańczuk')).toBe('PR');
    expect(initialsOf('  anna  maria  kowalska ')).toBe('AM');
  });

  it('copes with one word and with an empty name', () => {
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('   ')).toBe('?');
  });
});
