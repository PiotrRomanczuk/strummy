/**
 * Shell-level render coverage for the Claude Design AdminDashboard — "is the
 * platform healthy, and who's stuck?": greeting verdict, platform pulse,
 * trending churn, cohort health, live services, audit log, pending invites,
 * locked accounts and the Strummy AI strip.
 *
 * jsdom applies no media queries; the phone and desktop layouts are the same
 * cards, so each section renders once.
 *
 * @see components/dashboard/admin/AdminDashboard.tsx
 * @see components/dashboard/admin/LockedAccountsCard.tsx
 */
import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import type { AdminPendingInvite, PlatformPulse } from '@/lib/services/admin-dashboard-queries';
import type { AdminPlatform } from '@/lib/services/admin-platform-queries';
import type { AuditEntry } from '@/lib/services/admin-audit-queries';
import type { LockedAccount } from '@/app/actions/admin/lockout';

const mockUnlockAccount = jest.fn();
jest.mock('@/app/actions/admin/lockout', () => ({
  unlockAccount: (...args: unknown[]) => mockUnlockAccount(...args),
}));

import { AdminDashboard } from './AdminDashboard';

// Local time components (not a 'Z' ISO literal) so the relative-timestamp
// math behaves the same regardless of the machine/CI timezone running the
// suite.
const NOW = new Date(2026, 6, 20, 10, 0, 0);

const PULSE: PlatformPulse = {
  totalUsers: 128,
  totalStudents: 100,
  totalTeachers: 20,
  totalSongs: 340,
  totalLessons: 512,
};

const PLATFORM: AdminPlatform = {
  pulse: {
    active30: 64,
    active30Prev: 50,
    lessonsWeek: 30,
    lessonsWeekPrev: 40,
    newSignups7d: 3,
    retention28: 82,
  },
  atRisk: [
    {
      id: 'student-liam',
      name: 'Liam Fox',
      email: 'liam@example.com',
      color: null,
      teacher: 'Sarah Connor',
      daysQuiet: 24,
    },
  ],
  cohorts: [
    { key: 'new', count: 10, healthy: 6, atRisk: 3, dormant: 1 },
    { key: 'active', count: 50, healthy: 40, atRisk: 5, dormant: 5 },
    { key: 'long', count: 40, healthy: 30, atRisk: 2, dormant: 8 },
  ],
  studentCount: 100,
  atRiskCount: 7,
};

const AUDIT: AuditEntry[] = [
  {
    id: 'audit-1',
    at: new Date(2026, 6, 20, 9, 15, 0).toISOString(),
    actorRole: 'teacher',
    actorName: 'sarah@example.com',
    eventKey: 'lesson.created',
    params: { target: 'Lesson #12' },
    role: 'teacher',
    who: 'sarah@example.com',
    verb: 'created',
    object: 'Lesson #12',
  },
  {
    id: 'audit-2',
    at: new Date(2026, 6, 18, 10, 0, 0).toISOString(),
    actorRole: 'admin',
    actorName: 'admin@example.com',
    eventKey: 'profile.role_changed',
    params: { target: 'Noah Bell', roleChanges: [{ role: 'teacher', isGranted: true }] },
    role: 'admin',
    who: 'admin@example.com',
    verb: 'changed the role of',
    object: 'Noah Bell',
  },
  {
    id: 'audit-3',
    at: new Date(2026, 6, 19, 10, 0, 0).toISOString(),
    actorRole: 'student',
    actorName: 'Ola Student',
    eventKey: 'assignment.status_changed',
    params: { target: 'Barre drill', fromStatus: 'in_progress', toStatus: 'completed' },
    role: 'teacher',
    who: 'Ola Student',
    verb: 'changed the status of',
    object: 'assignment “Barre drill”',
  },
];

const INVITES: AdminPendingInvite[] = [
  {
    id: 'invite-1',
    email: 'new.teacher@example.com',
    createdAt: new Date(2026, 6, 20, 8, 0, 0).toISOString(), // < 1 day ago
  },
  {
    id: 'invite-2',
    email: 'pending.student@example.com',
    createdAt: new Date(2026, 5, 1).toISOString(), // well over 14 days ago
  },
];

const LOCKED_ACCOUNTS: LockedAccount[] = [
  {
    id: 'user-9',
    email: 'locked.user@example.com',
    fullName: 'Marta Kowalska',
    failedLoginAttempts: 5,
    lockedUntil: new Date(2026, 6, 21, 12, 0, 0).toISOString(),
  },
];

const baseProps = {
  pulse: PULSE,
  platform: PLATFORM,
  audit: AUDIT,
  invites: INVITES,
  lockedAccounts: LOCKED_ACCOUNTS,
  now: NOW,
};

const HEALTH = {
  services: {
    db: {
      id: 'supabase_remote',
      name: 'Database',
      status: 'healthy',
      latencyMs: 12,
      messageCode: 'ok',
    },
    ai: {
      id: 'openrouter',
      name: 'OpenRouter',
      status: 'degraded',
      latencyMs: 1800,
      messageCode: 'timeout',
      messageParams: { ms: 1800 },
    },
    mail: {
      id: 'email_smtp',
      name: 'Email',
      status: 'unconfigured',
      messageCode: 'not_configured',
    },
  },
};

const mockFetch = jest.fn();

beforeAll(() => {
  global.fetch = mockFetch as unknown as typeof fetch;
});

describe('AdminDashboard', () => {
  beforeEach(() => {
    mockUnlockAccount.mockReset();
    mockUnlockAccount.mockResolvedValue({ success: true });
    mockFetch.mockReset();
    mockFetch.mockResolvedValue({ ok: true, json: async () => HEALTH });
  });

  it('counts the header from the service checks and keeps the invite action', async () => {
    render(<AdminDashboard {...baseProps} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Checking services…' })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: '1 service needs attention' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Invite user/ })).toHaveAttribute(
      'href',
      '/dashboard/users/new'
    );
  });

  it('names the failing service in the header and speaks Polish under pl', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ services: { db: { ...HEALTH.services.db, status: 'error' } } }),
    });
    renderPolish(<AdminDashboard {...baseProps} />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Awaria: baza danych' })
    ).toBeInTheDocument();
    expect(screen.getByText(/Platforma · /)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Zaproś użytkownika/ })).toBeInTheDocument();
  });

  it('says nobody has gone quiet when the at-risk list is empty', () => {
    render(
      <AdminDashboard {...baseProps} platform={{ ...PLATFORM, atRisk: [], atRiskCount: 0 }} />
    );

    expect(screen.getAllByText('Every active student practised this month.')).toHaveLength(2);
  });

  it('renders the platform pulse metrics with week-over-week deltas', () => {
    render(<AdminDashboard {...baseProps} />);

    expect(
      screen.getByText('Students who practised or had a lesson in the last 30 days: 64.')
    ).toBeInTheDocument();
    expect(screen.getByText('+28%')).toBeInTheDocument(); // 50 → 64
    expect(screen.getByText('-25%')).toBeInTheDocument(); // 40 → 30
    expect(screen.getByText('82%')).toBeInTheDocument(); // retention
    expect(screen.getByText('+3')).toBeInTheDocument(); // new signups
    expect(screen.getAllByText('340').length).toBeGreaterThanOrEqual(1); // songs (desktop + phone)
    expect(screen.getByText('100')).toBeInTheDocument(); // students strip
    expect(screen.getByText('20')).toBeInTheDocument(); // teachers strip
  });

  it('lists trending-churn students with a profile link and a draft email', () => {
    render(<AdminDashboard {...baseProps} />);

    expect(screen.getByText('7 students at risk')).toBeInTheDocument();
    const link = screen
      .getAllByText('Liam Fox')
      .map((el) => el.closest('a'))
      .find(Boolean);
    expect(link).toHaveAttribute('href', '/dashboard/users/student-liam');
    expect(screen.getByRole('link', { name: 'Draft email' })).toHaveAttribute(
      'href',
      'mailto:liam@example.com'
    );
  });

  it('renders cohort health by tenure', () => {
    render(<AdminDashboard {...baseProps} />);

    expect(screen.getByText('Students: 100 · by last practice')).toBeInTheDocument();
    expect(screen.getByText('New (0–3 mo)')).toBeInTheDocument();
    expect(screen.getByText('Active (3–12 mo)')).toBeInTheDocument();
    expect(screen.getByText('Long-term (1y+)')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /over 30: 8/ })).toBeInTheDocument();
  });

  it('fetches /api/health once and lists the checked services with their notes', async () => {
    render(<AdminDashboard {...baseProps} />);

    await waitFor(() => expect(screen.getAllByText('1/2 OK').length).toBeGreaterThan(0));
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith('/api/health', { cache: 'no-store' });
    expect(screen.getAllByText('Database').length).toBeGreaterThan(0);
    expect(screen.queryByText('Email')).not.toBeInTheDocument();
    expect(screen.getByText('No response within 1800 ms')).toBeInTheDocument();
    expect(screen.getAllByText('1.8 s').length).toBeGreaterThan(0);
  });

  it('on a phone lists only problem services until "Show all" is pressed', async () => {
    const user = userEvent.setup();
    render(<AdminDashboard {...baseProps} />);

    const db = (await screen.findAllByText('Database'))[0].closest('div[class*="border-b"]');
    expect(db).toHaveClass('max-md:hidden');
    await user.click(screen.getByRole('button', { name: 'Show all (2)' }));
    expect(db).not.toHaveClass('max-md:hidden');
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
  });

  it('renders every section once, in one column', () => {
    render(<AdminDashboard {...baseProps} />);

    for (const name of [
      'Services',
      'Churn risk · 90 days',
      'Locked accounts',
      'Pending invites',
      'Cohort health',
      'Audit log',
    ]) {
      expect(screen.getAllByText(name)).toHaveLength(1);
    }
  });

  it('shows a retry when the check fails and asks again on click', async () => {
    const user = userEvent.setup();
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    render(<AdminDashboard {...baseProps} />);

    expect((await screen.findAllByText('Could not check the services.')).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button', { name: 'Retry' })[0]);
    await waitFor(() => expect(screen.getAllByText('1/2 OK').length).toBeGreaterThan(0));
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('renders the audit log and filters it by role', async () => {
    const user = userEvent.setup();
    render(<AdminDashboard {...baseProps} />);

    expect(screen.getByText('Lesson #12')).toBeInTheDocument();
    expect(screen.getByText('45 min. ago')).toBeInTheDocument();
    expect(screen.getByText('2 days ago')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Admin' }));
    expect(screen.getByRole('button', { name: 'Admin' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Lesson #12')).not.toBeInTheDocument();
    expect(screen.getByText('Noah Bell')).toBeInTheDocument();

    // A student's event carries the legacy label `teacher` but is not a teacher's.
    await user.click(screen.getByRole('button', { name: 'Teacher' }));
    expect(screen.getByText('Lesson #12')).toBeInTheDocument();
    expect(screen.queryByText('assignment “Barre drill”')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(screen.getByText('Nothing recorded.')).toBeInTheDocument();
  });

  it('builds the audit sentence from the event key in Polish', () => {
    renderPolish(<AdminDashboard {...baseProps} />);

    const row = screen.getByText('Noah Bell').closest('div') as HTMLElement;
    expect(row).toHaveTextContent('admin@example.com zmienił rolę użytkownika Noah Bell');
    expect(screen.getByText('Ola Student')).toBeInTheDocument();
    expect(screen.getByText(/zmienił status zadania/)).toBeInTheDocument();
    expect(screen.getByText('45 min temu')).toBeInTheDocument();
  });

  it('renders pending invites with relative timestamps', () => {
    render(<AdminDashboard {...baseProps} />);

    expect(screen.getByText('Pending invites')).toBeInTheDocument();
    expect(screen.getByText('2 open')).toBeInTheDocument();

    expect(screen.getByText('new.teacher@example.com')).toBeInTheDocument();
    expect(screen.getByText('invited today')).toBeInTheDocument();

    expect(screen.getByText('pending.student@example.com')).toBeInTheDocument();
    expect(screen.getByText('invited Jun 1')).toBeInTheDocument();
  });

  it('shows the no-pending-invites empty state', () => {
    render(<AdminDashboard {...baseProps} invites={[]} />);

    expect(screen.getByText('No pending invitations.')).toBeInTheDocument();
    expect(screen.queryByText('new.teacher@example.com')).not.toBeInTheDocument();
  });

  it('renders locked accounts and unlocks one on click', async () => {
    const user = userEvent.setup();
    render(<AdminDashboard {...baseProps} />);

    expect(screen.getByText('Locked accounts')).toBeInTheDocument();
    expect(screen.getByText('Marta Kowalska')).toBeInTheDocument();
    expect(screen.getByText(/5 failed attempts · locked until/)).toBeInTheDocument();

    await user.click(screen.getByTestId('unlock-account-user-9'));

    expect(mockUnlockAccount).toHaveBeenCalledWith('user-9');
    expect(await screen.findByText('Account unlocked: Marta Kowalska.')).toBeInTheDocument();
    expect(screen.queryByTestId('unlock-account-user-9')).not.toBeInTheDocument();
  });

  it('says so when unlocking fails and keeps the account listed', async () => {
    const user = userEvent.setup();
    mockUnlockAccount.mockResolvedValue({ success: false, error: 'Failed to unlock account' });
    render(<AdminDashboard {...baseProps} />);

    await user.click(screen.getByTestId('unlock-account-user-9'));

    expect(await screen.findByText('Could not unlock the account.')).toBeInTheDocument();
    expect(screen.getByTestId('unlock-account-user-9')).toBeEnabled();
  });

  it('hides the locked accounts card when there are no locked accounts', () => {
    render(<AdminDashboard {...baseProps} lockedAccounts={[]} />);

    expect(screen.queryByText('Locked accounts')).not.toBeInTheDocument();
    expect(screen.queryByTestId('locked-accounts-list')).not.toBeInTheDocument();
  });

  it('points the Strummy AI strip at the quietest student', () => {
    render(<AdminDashboard {...baseProps} />);

    const strip = screen.getByText('Strummy AI').closest('section') as HTMLElement;
    expect(
      within(strip).getByText('Liam Fox has been quiet longest. Prepare a plan to bring them back?')
    ).toBeInTheDocument();
    expect(within(strip).getByRole('link', { name: 'Draft plan' })).toHaveAttribute(
      'href',
      '/dashboard/ai'
    );
  });
});
