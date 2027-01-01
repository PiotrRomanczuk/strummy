/** The student's repertoire page: whose list it opens, what it takes from the address, and a read that failed. */

import RepertoirePage from './page';
import { getStudentRepertoireAction } from '@/app/actions/repertoire';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getStudentFeatures } from '@/lib/services/student-feature-access';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: '' }));
jest.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
jest.mock('@/components/repertoire', () => ({ Repertoire: () => null }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/app/actions/repertoire', () => ({ getStudentRepertoireAction: jest.fn() }));
jest.mock('@/lib/services/student-feature-access', () => ({ getStudentFeatures: jest.fn() }));

const signIn = (over: Record<string, unknown> = {}) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'account-1' },
    profileId: 'profile-1',
    isAdmin: false,
    isTeacher: false,
    ...over,
  } as never);
/** The props the page hands to the list. */
const open = async (search: Record<string, string | string[]> = {}) => {
  const tree = await RepertoirePage({ searchParams: Promise.resolve(search) });
  return (tree.props as { children: { props: Record<string, unknown> } }).children.props;
};

beforeEach(() => {
  jest.clearAllMocks();
  signIn();
  jest.mocked(getStudentRepertoireAction).mockResolvedValue({ data: [{ id: 'e1' }] as never });
  jest.mocked(getStudentFeatures).mockResolvedValue([]);
});

describe('RepertoirePage', () => {
  it('sends a visitor to sign in', async () => {
    signIn({ user: null });
    await expect(open()).rejects.toThrow('redirect /sign-in?redirect=/dashboard/repertoire');
    expect(getStudentRepertoireAction).not.toHaveBeenCalled();
  });

  it("opens the student's own list, by profile and not by account", async () => {
    expect(await open()).toEqual({
      entries: [{ id: 'e1' }],
      canEdit: true,
      filters: { search: undefined, stage: undefined, sort: 'recent' },
      chordMapHref: undefined,
      isChordMapOff: false,
    });
    expect(getStudentRepertoireAction).toHaveBeenCalledWith('profile-1');
  });

  it.each([
    [
      { stage: 'mastered', sort: 'title' },
      { stage: 'mastered', sort: 'title' },
    ],
    [
      { stage: 'slow_tempo', sort: 'drop' },
      { stage: undefined, sort: 'recent' },
    ],
    [{ search: ['oasis', 'x'] }, { search: 'oasis' }],
  ])('takes %j from the address', async (search, filters) => {
    expect((await open(search)).filters).toMatchObject(filters);
  });

  it('shows the chord map to a student who has it; staff only look', async () => {
    jest.mocked(getStudentFeatures).mockResolvedValue(['chord-map'] as never);
    expect((await open()).chordMapHref).toBe('/dashboard/chord-map');

    signIn({ isTeacher: true });
    expect(await open()).toMatchObject({ canEdit: false, chordMapHref: undefined });
  });

  it('tells a student sent over by the chord map that it is off', async () => {
    expect((await open({ notice: 'chord-map' })).isChordMapOff).toBe(true);

    jest.mocked(getStudentFeatures).mockResolvedValue(['chord-map'] as never);
    expect((await open({ notice: 'chord-map' })).isChordMapOff).toBe(false);
  });

  it('a list that could not be read is an error, not an empty repertoire', async () => {
    jest.mocked(getStudentRepertoireAction).mockResolvedValue({ error: 'timeout' });
    await expect(open()).rejects.toThrow('timeout');
  });
});
