/**
 * Component tests: the student card under a module selection (#4049).
 *
 * With only `users` switched on, the card must not show a tab, tile, card or
 * link that belongs to another module: each of them led to a 404 or showed
 * data nobody can open.
 */

import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentProfile, StudentRecentLesson } from '@/lib/services/student-detail-queries';

jest.mock('next/navigation', () => {
  const nav = jest.requireActual('@/lib/testing/navigation-store');
  return {
    useRouter: jest.fn(() => ({ refresh: jest.fn(), push: nav.applyTestUrl })),
    usePathname: () => nav.TEST_PATHNAME,
    useSearchParams: nav.useTestSearchParams,
  };
});
jest.mock('@/app/actions/repertoire', () => ({ updateRepertoireEntryAction: jest.fn() }));
jest.mock('@/app/actions/student-features', () => ({ setStudentFeature: jest.fn() }));
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: jest.fn(),
  deleteShadowUser: jest.fn(),
  sendUserInvite: jest.fn(),
}));
jest.mock('@/lib/config/features', () => ({
  SHOW_PRACTICE_FEATURES: true,
  SHOW_SONG_EXTRAS: true,
}));

import { StudentDetail } from '@/components/users/student-detail/StudentDetail';
import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { applyTestUrl, resetTestSearch, TEST_PATHNAME } from '@/lib/testing/navigation-store';

const PROFILE: StudentProfile = {
  id: 'student-1',
  fullName: 'Jamie Fret',
  email: 'jamie@example.com',
  createdAt: '2026-01-15T12:00:00Z',
  isShadow: false,
  inviteEmail: null,
  hasSignedIn: true,
  phone: null,
  instrument: null,
  skillLevel: null,
  avatarColor: null,
  startDate: null,
};

const LESSON: StudentRecentLesson = {
  id: 'lesson-1',
  scheduledAt: '2026-01-20T12:00:00Z',
  status: 'completed',
  title: 'Intro to chords',
  notes: 'Work on the F chord.',
};

type Role = { canEditProfile?: boolean; canSeeAccount?: boolean; isShadow?: boolean };

const renderCard = (role: Role = {}) =>
  render(
    <StudentDetail
      profile={{ ...PROFILE, isShadow: role.isShadow ?? false }}
      repertoire={[]}
      lessons={[LESSON]}
      preferences={null}
      practiceHistory={[]}
      practiceSessions={[]}
      nextLesson={null}
      canEdit
      canEditProfile={role.canEditProfile}
      canSeeAccount={role.canSeeAccount}
      lessonsCompleted={1}
      privateNote="Wants to play at a wedding."
    />
  );

const setModules = (value: string | undefined) => {
  if (value === undefined) delete process.env.NEXT_PUBLIC_ENABLED_MODULES;
  else process.env.NEXT_PUBLIC_ENABLED_MODULES = value;
};

const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

beforeEach(() => resetTestSearch());
afterEach(() => setModules(undefined));

describe('StudentDetail with only the users module on', () => {
  beforeEach(() => setModules('users'));

  it('keeps the overview as the only tab', async () => {
    await renderCard();
    expect(tabNames()).toEqual(['Overview']);
  });

  it('falls back to the overview when the address names a hidden tab', async () => {
    applyTestUrl(`${TEST_PATHNAME}?tab=lessons`);
    await renderCard();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Intro to chords')).not.toBeInTheDocument();
  });

  it('shows no tile, health badge or card fed by another module', async () => {
    await renderCard();
    expect(screen.queryByTestId('student-stat-tiles')).not.toBeInTheDocument();
    expect(screen.queryByText('Needs attention')).not.toBeInTheDocument();
    expect(screen.queryByText('Recent activity')).not.toBeInTheDocument();
    expect(screen.queryByText('Next lesson')).not.toBeInTheDocument();
    expect(screen.queryByTestId('student-features')).not.toBeInTheDocument();
  });

  it('keeps the teacher goals but not the lesson notes', async () => {
    await renderCard();
    expect(screen.getByTestId('student-goals-note')).toHaveTextContent(
      'Wants to play at a wedding.'
    );
    expect(screen.queryByText('Work on the F chord.')).not.toBeInTheDocument();
  });

  it('has no link that leaves the users module', async () => {
    await renderCard({ canEditProfile: true, canSeeAccount: true });
    // Read before the menu opens: an open menu hides the rest of the page from roles.
    const pageLinks = screen.getAllByRole('link');
    const trigger = screen.getByRole('button', { name: /^More/ });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    await screen.findByRole('menu');
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Account' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Import songs' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Chord map' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
    const outside = pageLinks
      .concat(screen.getAllByRole('menuitem'))
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/dashboard') && !href.startsWith('/dashboard/users'));
    expect(outside).toEqual([]);
  });

  it('drops the empty "More" menu for a teacher who cannot edit the student', async () => {
    await renderCard();
    expect(screen.queryByRole('button', { name: /^More/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Message' })).toBeInTheDocument();
  });

  it('still lets a profile without an account be invited and deleted', async () => {
    await renderCard({ isShadow: true });
    expect(screen.getByRole('button', { name: /^More/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
  });
});

describe('StudentDetail with lessons on (songs and users come with it)', () => {
  beforeEach(() => setModules('lessons'));

  it('shows the lesson parts and song import, but nothing of the other modules', async () => {
    await renderCard();
    expect(tabNames()).toEqual(['Overview', 'Lessons']);
    expect(screen.getByRole('link', { name: 'Schedule lesson' })).toBeInTheDocument();
    expect(screen.getByText('Work on the F chord.')).toBeInTheDocument();
    expect(screen.getByTestId('student-stat-tiles').children).toHaveLength(2);
    // Song harmony belongs to songs; the chord map to skills, which is off.
    const features = screen.getByTestId('student-features');
    expect(features.querySelectorAll('[role="switch"]')).toHaveLength(1);
  });
});

describe('StudentDetail with no module selection', () => {
  it('shows every tab, as in production', async () => {
    await renderCard();
    expect(tabNames()).toEqual(
      expect.arrayContaining(['Overview', 'Lessons', 'Repertoire0', 'Skills', 'Practice Log'])
    );
    expect(screen.getByTestId('student-stat-tiles').children).toHaveLength(4);
  });
});
