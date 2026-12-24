import { render, screen } from '@testing-library/react';
import SongsPage from '@/app/dashboard/songs/page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getSongsForList } from '@/lib/services/songs-list-queries';
import { redirect } from 'next/navigation';

// This file used to test app/dashboard/songs/[id]/page.tsx (the old
// SongDetail/SongLessons/SongAssignments/SongStudents composition, gated by a
// redirect-to-sign-in check). That page has since been rewritten around a
// single SongDetail component with a notFound()-based 404 instead —
// none of the mocked behavior exists anymore. This file's name/location
// actually matches app/dashboard/songs/page.tsx (the songs LIST
// page), which had no coverage at all, so the test now targets that page.
jest.mock('@/app/design-preview/design-tokens.css', () => ({}), { virtual: true });

jest.mock('next/navigation', () => ({
  redirect: jest.fn(),
}));

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn(),
}));

jest.mock('@/lib/services/songs-list-queries', () => ({
  ...jest.requireActual('@/lib/services/songs-list-queries'),
  getSongsForList: jest.fn(),
}));

// Student viewers get per-row "want to learn" state, which hits Supabase — out
// of scope for a page-level access test, and `cookies()` is unavailable here.
jest.mock('@/lib/services/song-detail-queries', () => ({
  getViewerRepertoireSongIds: jest.fn().mockResolvedValue(new Set<string>()),
}));

jest.mock('@/components/songs/SongsList', () => ({
  SongsList: ({
    songs,
    total,
    canCreate,
  }: {
    songs: { id: string; title: string }[];
    total: number;
    canCreate: boolean;
  }) => (
    <div data-testid="songs-list">
      <span data-testid="songs-total">{total}</span>
      <span data-testid="can-create">{String(canCreate)}</span>
      {songs.map((song) => (
        <span key={song.id} data-testid="song-title">
          {song.title}
        </span>
      ))}
    </div>
  ),
}));

const mockGetUserWithRolesSSR = getUserWithRolesSSR as jest.MockedFunction<
  typeof getUserWithRolesSSR
>;
const mockGetSongsForList = getSongsForList as jest.MockedFunction<typeof getSongsForList>;

const mockSongsResult = {
  songs: [{ id: 'song-1', title: 'Wonderwall' } as never],
  total: 1,
  page: 1,
  totalPages: 1,
  breakdown: { beginner: 1, intermediate: 0, advanced: 0, unset: 0 },
  categories: [],
  allCategoriesTotal: 1,
};

describe('SongsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('redirects to sign-in if no user', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      user: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    });

    try {
      await SongsPage({ searchParams: Promise.resolve({}) });
    } catch {
      // redirect throws in Next.js
    }

    expect(redirect).toHaveBeenCalledWith('/sign-in?redirect=/dashboard/songs');
  });

  it('renders the songs list for an authorized user', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      user: { id: 'admin-1', email: 'admin@example.com' } as any,
      isAdmin: true,
      isTeacher: false,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    });
    mockGetSongsForList.mockResolvedValue(mockSongsResult);

    const jsx = await SongsPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    expect(screen.getByTestId('songs-list')).toBeInTheDocument();
    expect(screen.getByTestId('songs-total')).toHaveTextContent('1');
    expect(screen.getByTestId('can-create')).toHaveTextContent('true');
    expect(screen.getByTestId('song-title')).toHaveTextContent('Wonderwall');
  });

  it('denies create access to a student', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      user: { id: 'student-1', email: 'student@example.com' } as any,
      isAdmin: false,
      isTeacher: false,
      isStudent: true,
      isParent: false,
      isDevelopment: false,
    });
    mockGetSongsForList.mockResolvedValue(mockSongsResult);

    const jsx = await SongsPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    expect(screen.getByTestId('can-create')).toHaveTextContent('false');
  });

  it('parses search params into filters passed to getSongsForList', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      user: { id: 'teacher-1', email: 'teacher@example.com' } as any,
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    });
    mockGetSongsForList.mockResolvedValue(mockSongsResult);

    await SongsPage({
      searchParams: Promise.resolve({ level: 'beginner', search: 'wonder', sort: 'title' }),
    });

    expect(mockGetSongsForList).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'teacher-1' }),
      { isAdmin: false, isTeacher: true, isStudent: false },
      expect.objectContaining({ level: 'beginner', search: 'wonder', sort: 'title', page: 1 })
    );
  });

  it.each([
    ['an unknown key', { key: 'H' }, { key: undefined }],
    ['a key only imported songs have', { key: 'Bb' }, { key: 'Bb' }],
    ['a repeated value', { key: ['Am', 'H'], level: ['starter', 'x'] }, { key: 'Am' }],
    ['an unknown level and sort', { level: 'expert', sort: 'drop' }, { sort: 'newest' }],
    ['a page that is not a page', { page: '-1' }, { page: 1 }],
    ['a page that is not a number', { page: '2nd' }, { page: 1 }],
    ['blank text', { author: '  ', search: ' ' }, { author: undefined, search: undefined }],
    ['an unknown technique', { technique: 'x', difficulty: 'y' }, { technique: undefined }],
  ])('never passes %s on to the database', async (_what, searchParams, expected) => {
    const person = { user: { id: 'teacher-1' }, isTeacher: true };
    mockGetUserWithRolesSSR.mockResolvedValue(person as never);
    mockGetSongsForList.mockResolvedValue(mockSongsResult);

    await SongsPage({ searchParams: Promise.resolve(searchParams) });

    const [, , filters] = mockGetSongsForList.mock.calls[0];
    expect(filters).toMatchObject(expected);
  });
});
