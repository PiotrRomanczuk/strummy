import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import ExercisesPage from '@/app/dashboard/exercises/page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { listExerciseSongs, listSongExercises } from '@/lib/services/song-exercises';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/dashboard/exercises',
  useSearchParams: () => new URLSearchParams(),
  redirect: jest.fn(() => {
    throw new Error('NEXT_REDIRECT');
  }),
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var', className: 'font' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/song-exercises', () => ({
  listSongExercises: jest.fn(),
  listExerciseSongs: jest.fn(),
}));
jest.mock('@/app/actions/song-exercises', () => ({ deleteSongExercise: jest.fn() }));

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const exercise: SongExercise = {
  id: 'e1',
  songId: SONG,
  songTitle: 'Come Together',
  songAuthor: 'The Beatles',
  partN: 3,
  name: 'Main riff',
  kind: 'riff',
  tempoPercent: 60,
  source: 'backing',
  note: null,
  createdAt: '2026-11-26T10:00:00Z',
};

const signIn = (role: { isAdmin?: boolean; isTeacher?: boolean } | null) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: role ? ({ id: 'u1' } as never) : null,
    isAdmin: Boolean(role?.isAdmin),
    isTeacher: Boolean(role?.isTeacher),
    isStudent: false,
    isParent: false,
    isDevelopment: false,
  } as never);

const renderPage = async () =>
  renderPolish(await ExercisesPage({ searchParams: Promise.resolve({}) }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(listExerciseSongs).mockResolvedValue([{ id: SONG, title: 'Come Together' }]);
});

describe('ExercisesPage', () => {
  it('shows the exercises of the page', async () => {
    signIn({ isTeacher: true });
    jest.mocked(listSongExercises).mockResolvedValue({ ok: true, exercises: [exercise], total: 1 });
    await renderPage();
    expect(screen.getByText('Main riff')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the empty library when there are no exercises', async () => {
    signIn({ isAdmin: true });
    jest.mocked(listSongExercises).mockResolvedValue({ ok: true, exercises: [], total: 0 });
    await renderPage();
    expect(screen.getByText('Nie ma jeszcze ćwiczeń')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a load error with a retry, not the empty library, when the query failed', async () => {
    signIn({ isTeacher: true });
    jest.mocked(listSongExercises).mockResolvedValue({ ok: false });
    await renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać ćwiczeń.');
    expect(screen.queryByText('Nie ma jeszcze ćwiczeń')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ponów' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('sends a page past the end to the last page, whether the query answers or rejects the range', async () => {
    signIn({ isTeacher: true });
    const goTo = (page: string) =>
      ExercisesPage({ searchParams: Promise.resolve({ kind: 'riff', page }) });
    jest.mocked(listSongExercises).mockResolvedValueOnce({ ok: true, exercises: [], total: 61 });
    await expect(goTo('9')).rejects.toThrow('NEXT_REDIRECT');
    expect(jest.requireMock('next/navigation').redirect).toHaveBeenLastCalledWith(
      '/dashboard/exercises?kind=riff&page=3'
    );

    jest
      .mocked(listSongExercises)
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, exercises: [exercise], total: 61 });
    await expect(goTo('9')).rejects.toThrow('NEXT_REDIRECT');
    expect(jest.requireMock('next/navigation').redirect).toHaveBeenLastCalledWith(
      '/dashboard/exercises?kind=riff&page=3'
    );
  });

  it('keeps the load error when even the first page fails', async () => {
    signIn({ isTeacher: true });
    jest.mocked(listSongExercises).mockResolvedValue({ ok: false });
    renderPolish(await ExercisesPage({ searchParams: Promise.resolve({ page: '4' }) }));
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać ćwiczeń.');
  });

  it('sends a visitor to sign in and hides the library from a student', async () => {
    signIn(null);
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT');
    signIn({});
    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(listSongExercises).not.toHaveBeenCalled();
  });
});
