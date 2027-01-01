import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import PracticePage from '@/app/dashboard/practice/page';
import { getPracticeSessions, getStudentRepertoireSongs } from '@/app/actions/practice';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { practiceFailure } from '@/lib/services/practice-errors';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';

const features = { SHOW_PRACTICE_FEATURES: true };
jest.mock('@/lib/config/features', () => ({
  get SHOW_PRACTICE_FEATURES() {
    return features.SHOW_PRACTICE_FEATURES;
  },
}));

const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }),
  redirect: jest.fn((to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  }),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/app/actions/practice', () => ({
  getPracticeSessions: jest.fn(),
  getStudentRepertoireSongs: jest.fn(),
  logPracticeSession: jest.fn(),
  deletePracticeSession: jest.fn(),
}));

const session = {
  id: 's1',
  song_id: null,
  song: null,
  duration_minutes: 30,
  bpm_practiced: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  canUndo: false,
};

const signIn = (isSignedIn: boolean) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: isSignedIn ? ({ id: 'u1' } as never) : null,
  } as never);

const renderPage = async () => renderPolish(await resolveServerTree(await PracticePage()));

beforeEach(() => {
  jest.clearAllMocks();
  __setMockLocale('pl');
  features.SHOW_PRACTICE_FEATURES = true;
  jest.mocked(getStudentRepertoireSongs).mockResolvedValue({ songs: [] });
});

afterEach(() => __setMockLocale('en'));

describe('PracticePage', () => {
  it('heads the log with the totals of every session, not only the listed ones', async () => {
    signIn(true);
    jest.mocked(getPracticeSessions).mockResolvedValue({
      sessions: [session],
      totals: { sessionCount: 73, totalMinutes: 1460 },
    });
    await renderPage();
    expect(screen.getByText(/73/)).toHaveTextContent('73 sesje · 24 h 20 min zarejestrowanych');
    expect(screen.getByText('ostatnie 1 sesja')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a load error with a retry, not "no sessions", when the history cannot be read', async () => {
    signIn(true);
    jest.mocked(getPracticeSessions).mockResolvedValue(practiceFailure('load_failed'));
    await renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać historii.');
    fireEvent.click(screen.getByRole('button', { name: 'Ponów' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    // The log form stays usable beside the error.
    expect(screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' })).toBeInTheDocument();
  });

  it('sends a visitor to sign in, and everyone to the dashboard while practice is switched off', async () => {
    signIn(false);
    await expect(PracticePage()).rejects.toThrow('NEXT_REDIRECT /sign-in');
    signIn(true);
    features.SHOW_PRACTICE_FEATURES = false;
    await expect(PracticePage()).rejects.toThrow('NEXT_REDIRECT /dashboard');
    expect(getPracticeSessions).not.toHaveBeenCalled();
  });
});
