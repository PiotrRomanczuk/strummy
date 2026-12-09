/** Conflicts page: signed-in teachers and admins only; load errors show fixed text. */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { redirect } from 'next/navigation';

import CalendarConflictsPage from './page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { fetchPendingConflicts } from '@/app/actions/calendar-conflicts';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));
jest.mock('next/navigation', () => ({
  redirect: jest.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
jest.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/app/actions/calendar-conflicts', () => ({ fetchPendingConflicts: jest.fn() }));
jest.mock('./ConflictList', () => ({
  ConflictList: ({ conflicts }: { conflicts: unknown[] }) => (
    <div data-testid="conflict-list">{conflicts.length}</div>
  ),
}));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
const signIn = (roles: Partial<Session>) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'u1' },
    profileId: 'p1',
    isAdmin: false,
    isTeacher: false,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
    ...roles,
  } as Session);

beforeEach(() => jest.clearAllMocks());

describe('CalendarConflictsPage', () => {
  it('sends an anonymous visitor to sign-in', async () => {
    signIn({ user: null });
    await expect(CalendarConflictsPage()).rejects.toThrow(
      'redirect:/sign-in?redirect=/dashboard/calendar/conflicts'
    );
  });

  it('sends a student back to the calendar without loading conflicts', async () => {
    signIn({ isStudent: true });
    await expect(CalendarConflictsPage()).rejects.toThrow('redirect:/dashboard/calendar');
    expect(fetchPendingConflicts).not.toHaveBeenCalled();
  });

  it.each([{ isTeacher: true }, { isAdmin: true }])('renders the list for %o', async (roles) => {
    signIn(roles);
    jest
      .mocked(fetchPendingConflicts)
      .mockResolvedValue({ success: true, conflicts: [{ id: 'c1' }] as never });
    render(await CalendarConflictsPage());
    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByTestId('conflict-list')).toHaveTextContent('1');
  });

  it('shows the translated load error, not a server message', async () => {
    signIn({ isTeacher: true });
    jest.mocked(fetchPendingConflicts).mockResolvedValue({ success: false, code: 'load_failed' });
    render(await CalendarConflictsPage());
    expect(screen.getByText('conflictsLoadFailed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'conflictsRetry' })).toHaveAttribute(
      'href',
      '/dashboard/calendar/conflicts'
    );
    expect(screen.queryByTestId('conflict-list')).not.toBeInTheDocument();
  });
});
