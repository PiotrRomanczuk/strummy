/** Song card page: a visitor without a session goes to sign-in and comes back to the card. */
import { redirect } from 'next/navigation';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

import SongCardPage from './page';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('next/navigation', () => ({
  notFound: jest.fn(),
  redirect: jest.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  }),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;
const SONG_ID = '6f0b5c1e-2d4a-4b8e-9c3f-1a2b3c4d5e6f';

const open = (query: Record<string, string | string[] | undefined>) =>
  SongCardPage({ params: Promise.resolve({ id: SONG_ID }), searchParams: Promise.resolve(query) });

describe('SongCardPage sign-in guard', () => {
  beforeEach(() => {
    mockRoles.mockResolvedValue({ user: null } as unknown as Awaited<
      ReturnType<typeof getUserWithRolesSSR>
    >);
  });

  it('sends a visitor to sign-in with the card as the way back', async () => {
    await expect(open({})).rejects.toThrow('NEXT_REDIRECT');
    expect(redirect).toHaveBeenCalledWith(
      `/sign-in?redirect=${encodeURIComponent(`/dashboard/songs/${SONG_ID}/card`)}`
    );
  });

  it('keeps the practice position of the link', async () => {
    await expect(open({ part: 'chorus', loop: ['1', '2'], tempo: undefined })).rejects.toThrow(
      'NEXT_REDIRECT'
    );
    const target = `/dashboard/songs/${SONG_ID}/card?part=chorus&loop=1&loop=2`;
    expect(redirect).toHaveBeenCalledWith(`/sign-in?redirect=${encodeURIComponent(target)}`);
  });
});
