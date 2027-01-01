/**
 * Component tests: the student card on a phone (design v2 1f, OpenProject #4111).
 * Layout is CSS (`max-md:`), so these check what each box holds and which
 * classes move it: the pinned bar carries only the actions that exist for this
 * viewer and profile, "More" stays out of it, and a phone keeps two tiles.
 */
import React from 'react';
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { anonymizedEmailFor } from '@/lib/auth/account-deletion.constants';
import type { StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';
import { renderServerTree as render } from '@/lib/testing/intl-test-utils';

import { StudentDetailHeader } from './StudentDetail.Header';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: jest.fn(), push: jest.fn() })),
}));
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: jest.fn(),
  deleteShadowUser: jest.fn(),
  sendUserInvite: jest.fn(),
}));
jest.mock('@/lib/config/features', () => ({ SHOW_PRACTICE_FEATURES: false }));

const HEALTH: StudentHealth = { status: 'on_track', daysSincePractice: 2, lastPracticedAt: null };
const STATS = {
  streak: 3,
  daysSincePractice: 2,
  attendance: 92,
  attended: 25,
  repertoire: 8,
  lessonsCompleted: 23,
};

const profile = (overrides: Partial<StudentProfile> = {}): StudentProfile => ({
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
  ...overrides,
});

const renderHeader = (p: StudentProfile, canEdit = true) =>
  render(
    <StudentDetailHeader
      profile={p}
      preferences={null}
      health={HEALTH}
      stats={STATS}
      canEdit={canEdit}
      canEditProfile={canEdit}
    />
  );

const bar = () => screen.getByTestId('student-action-bar');

describe('student card header on a phone', () => {
  it('pins Message and Schedule lesson; More stays beside the name', async () => {
    await renderHeader(profile());
    expect(bar()).toHaveClass('max-md:fixed', 'md:contents');
    expect(within(bar()).getByRole('link', { name: 'Message' })).toBeInTheDocument();
    expect(within(bar()).getByRole('link', { name: 'Schedule lesson' })).toBeInTheDocument();
    expect(within(bar()).queryByTestId('header-more')).not.toBeInTheDocument();
    expect(screen.getByTestId('header-more').closest('.max-md\\:absolute')).not.toBeNull();
  });

  it('pins the invite for a profile without an account, and no Message', async () => {
    await renderHeader(profile({ isShadow: true, hasSignedIn: false, inviteEmail: 'j@e.com' }));
    expect(within(bar()).queryByRole('link', { name: 'Message' })).not.toBeInTheDocument();
    expect(within(bar()).queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
    expect(within(bar()).getByRole('button')).toBeInTheDocument();
  });

  it('pins nothing for an anonymised profile', async () => {
    await renderHeader(
      profile({ isShadow: true, hasSignedIn: false, email: anonymizedEmailFor('student-1') })
    );
    expect(screen.queryByTestId('student-action-bar')).not.toBeInTheDocument();
  });

  it('pins nothing for a viewer who is not staff', async () => {
    await renderHeader(profile(), false);
    expect(screen.queryByTestId('student-action-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('header-more')).not.toBeInTheDocument();
  });

  it('keeps attendance and repertoire on a phone and hides the other tiles there', async () => {
    await renderHeader(profile());
    const tile = (label: RegExp) => screen.getByText(label).parentElement as HTMLElement;
    expect(tile(/^Attendance$/i)).not.toHaveClass('max-md:hidden');
    expect(tile(/^Repertoire$/i)).not.toHaveClass('max-md:hidden');
    expect(tile(/^Lessons$/i)).toHaveClass('max-md:hidden');
  });
});
