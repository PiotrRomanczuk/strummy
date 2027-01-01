/**
 * Component tests: the card of an anonymised profile (OpenProject #4106).
 * `anonymize_account` leaves a kept profile with a marker address; the card
 * must not offer to invite, schedule or assign it, nor call it "unclaimed".
 */
import React from 'react';
import { screen } from '@testing-library/react';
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
  streak: 0,
  daysSincePractice: null,
  attendance: null,
  attended: 0,
  repertoire: 0,
  lessonsCompleted: 0,
};

const profile = (overrides: Partial<StudentProfile> = {}): StudentProfile => ({
  id: 'student-1',
  fullName: 'Usunięty użytkownik',
  email: anonymizedEmailFor('student-1'),
  createdAt: '2026-01-15T12:00:00Z',
  isShadow: true,
  inviteEmail: null,
  hasSignedIn: false,
  phone: null,
  instrument: null,
  skillLevel: null,
  avatarColor: null,
  startDate: null,
  ...overrides,
});

const renderCard = (p: StudentProfile) =>
  render(
    <StudentDetailHeader
      profile={p}
      preferences={null}
      health={HEALTH}
      stats={STATS}
      canEdit
      canEditProfile
      canSeeAccount
    />
  );

describe('StudentDetailHeader — anonymised profile', () => {
  it('shows one neutral line and none of the invite / schedule / unclaimed pieces', async () => {
    await renderCard(profile());
    expect(screen.getByTestId('student-anonymized-info')).toHaveTextContent(
      'This profile was anonymised'
    );
    expect(screen.queryByTestId('student-shadow-info')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Invite to Strummy/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
    expect(screen.queryByText('Unclaimed')).not.toBeInTheDocument();
    expect(screen.queryByText(/anonymized\.invalid/)).not.toBeInTheDocument();
  });

  it('still shows the unclaimed profile as before: invite, banner, badge', async () => {
    await renderCard(
      profile({ fullName: 'Jamie Fret', email: null, inviteEmail: 'j@example.com' })
    );
    expect(screen.queryByTestId('student-anonymized-info')).not.toBeInTheDocument();
    expect(screen.getByTestId('student-shadow-info')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Invite to Strummy/ })).toBeInTheDocument();
    expect(screen.getByText('Unclaimed')).toBeInTheDocument();
  });
});
