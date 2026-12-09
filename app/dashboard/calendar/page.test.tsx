/** Calendar page: integration cards (Google Calendar, Spotify) are staff-only. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import CalendarPage from './page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/lessons-queries', () => ({
  getLessonsInRange: jest.fn().mockResolvedValue([]),
}));
let mockGoogleRow: { user_id: string } | null = null;
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn().mockResolvedValue({
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mockGoogleRow }) }) }),
      }),
    }),
  }),
}));
const mockCountPendingConflicts = jest.fn();
jest.mock('@/lib/services/sync-conflict-queries', () => ({
  countPendingConflicts: (...args: unknown[]) => mockCountPendingConflicts(...args),
}));
jest.mock('@/components/lessons/MonthCalendar', () => ({ MonthCalendar: () => <div /> }));
jest.mock('@/components/lessons/attendance/AttendanceReview', () => ({
  AttendanceReview: () => <div />,
}));
jest.mock('@/components/lessons/integrations/HistoricalCalendarSync', () => ({
  HistoricalCalendarSync: () => <div />,
}));
jest.mock('@/components/lessons/integrations/CalendarWebhookControl', () => ({
  CalendarWebhookControl: () => <div />,
}));
jest.mock('@/components/settings/IntegrationsSection', () => ({
  IntegrationsSection: ({ pendingConflictsCount }: { pendingConflictsCount: number | null }) => (
    <div data-testid="integrations">{String(pendingConflictsCount)}</div>
  ),
}));

const mockRoles = getUserWithRolesSSR as jest.MockedFunction<typeof getUserWithRolesSSR>;

const renderAs = async (roles: { isTeacher: boolean; isAdmin: boolean; isStudent: boolean }) => {
  mockRoles.mockResolvedValue({
    user: { id: 'auth-1' },
    profileId: 'p-1',
    ...roles,
  } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
  await renderServerTree(await CalendarPage({ searchParams: Promise.resolve({}) }));
};

describe('CalendarPage', () => {
  it('hides the integration cards from a student', async () => {
    await renderAs({ isTeacher: false, isAdmin: false, isStudent: true });
    expect(screen.queryByTestId('integrations')).not.toBeInTheDocument();
    expect(screen.queryByText(/Connect your Google Calendar above/)).not.toBeInTheDocument();
  });

  beforeEach(() => {
    mockGoogleRow = null;
    mockCountPendingConflicts.mockReset();
  });

  it('shows them to a teacher', async () => {
    await renderAs({ isTeacher: true, isAdmin: false, isStudent: false });
    expect(screen.getByTestId('integrations')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+ New lesson' })).toBeInTheDocument();
  });

  it('gives a student no "new lesson" action', async () => {
    await renderAs({ isTeacher: false, isAdmin: false, isStudent: true });
    expect(screen.queryByRole('link', { name: '+ New lesson' })).not.toBeInTheDocument();
  });

  it('does not count conflicts without a Google connection', async () => {
    await renderAs({ isTeacher: true, isAdmin: false, isStudent: false });
    expect(mockCountPendingConflicts).not.toHaveBeenCalled();
    expect(screen.getByTestId('integrations')).toHaveTextContent('null');
  });

  it("passes the teacher's pending conflict count, by profile id", async () => {
    mockGoogleRow = { user_id: 'auth-1' };
    mockCountPendingConflicts.mockResolvedValue(3);
    await renderAs({ isTeacher: true, isAdmin: false, isStudent: false });
    expect(mockCountPendingConflicts).toHaveBeenCalledWith(expect.anything(), 'p-1');
    expect(screen.getByTestId('integrations')).toHaveTextContent('3');
  });
});
