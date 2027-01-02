/** The skills page is a student's: who is sent away, whose skills are read, and what a failed read does. */

import MySkillsPage from './page';
import { getSkills, getStudentSkills } from '@/lib/services/student-skills-queries';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: '' }));
jest.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
jest.mock('@/components/curriculum', () => ({ SkillsChecklist: () => null }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/student-skills-queries', () => ({
  getSkills: jest.fn(),
  getStudentSkills: jest.fn(),
}));

const signIn = (over: Record<string, unknown>) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'account-1' },
    profileId: 'profile-1',
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    ...over,
  } as never);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSkills).mockResolvedValue([]);
  jest.mocked(getStudentSkills).mockResolvedValue([]);
});

describe('MySkillsPage', () => {
  it.each([
    ['a visitor', { user: null }, '/sign-in?redirect=/dashboard/my-skills'],
    ['a teacher', { isTeacher: true }, '/dashboard/users'],
    ['an account that is not a student', { isStudent: false }, '/dashboard'],
  ])('sends %s away', async (_who, roles, path) => {
    signIn(roles);
    await expect(MySkillsPage()).rejects.toThrow(`redirect ${path}`);
    expect(getStudentSkills).not.toHaveBeenCalled();
  });

  it('reads the skills of the profile, not of the account', async () => {
    signIn({});
    await MySkillsPage();
    expect(jest.mocked(getStudentSkills).mock.calls).toEqual([['profile-1']]);
  });

  it('lets a failed read reach the error page', async () => {
    signIn({});
    jest.mocked(getStudentSkills).mockRejectedValue(new Error('Could not load the skills'));
    await expect(MySkillsPage()).rejects.toThrow('Could not load the skills');
  });
});
