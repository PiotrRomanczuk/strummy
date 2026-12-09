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
let mockWebhookRows: { id: string }[] = [];
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn().mockResolvedValue({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          eq: () =>
            table === 'webhook_subscriptions'
              ? { gt: () => ({ limit: async () => ({ data: mockWebhookRows }) }) }
              : { maybeSingle: async () => ({ data: mockGoogleRow }) },
        }),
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
jest.mock('@/components/lessons/integrations/CalendarIntegrations', () => ({
  CalendarIntegrations: ({
    pendingConflictsCount,
    isWebhookEnabled,
  }: {
    pendingConflictsCount: number | null;
    isWebhookEnabled: boolean;
  }) => (
    <div data-testid="integrations" data-webhook={String(isWebhookEnabled)}>
      {String(pendingConflictsCount)}
    </div>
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
  });

  beforeEach(() => {
    mockGoogleRow = null;
    mockWebhookRows = [];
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

  it('starts the sync switch on when an active channel exists', async () => {
    mockGoogleRow = { user_id: 'auth-1' };
    mockWebhookRows = [{ id: 'sub-1' }];
    mockCountPendingConflicts.mockResolvedValue(0);
    await renderAs({ isTeacher: true, isAdmin: false, isStudent: false });
    expect(screen.getByTestId('integrations')).toHaveAttribute('data-webhook', 'true');
  });

  it('starts the sync switch off without an active channel', async () => {
    mockGoogleRow = { user_id: 'auth-1' };
    mockCountPendingConflicts.mockResolvedValue(0);
    await renderAs({ isTeacher: true, isAdmin: false, isStudent: false });
    expect(screen.getByTestId('integrations')).toHaveAttribute('data-webhook', 'false');
  });
});
