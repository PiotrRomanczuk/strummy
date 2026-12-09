/**
 * Component tests: NotificationPreferences (design v2 4a-4c): unsubscribe
 * affordance, role filter and count, load / save errors.
 *
 * @see components/settings/notification-preferences/NotificationPreferences.tsx
 */

import React from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import NotificationPreferences from './NotificationPreferences';
import { useNotificationPreferences } from './useNotificationPreferences';
import type { NotificationPreference } from '@/types/notifications';

jest.mock('./useNotificationPreferences', () => ({
  useNotificationPreferences: jest.fn(),
}));

const mockUseNotificationPreferences = useNotificationPreferences as jest.Mock;

const makePreference = (
  type: NotificationPreference['notification_type'],
  enabled: boolean
): NotificationPreference => ({
  id: `pref-${type}`,
  user_id: 'user-123',
  notification_type: type,
  enabled,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

const toggleAll = jest.fn();
const togglePreference = jest.fn();

const hookState = (overrides: Record<string, unknown> = {}) =>
  mockUseNotificationPreferences.mockReturnValue({
    preferences: [],
    isLoading: false,
    loadFailed: false,
    saveFailed: false,
    togglePreference,
    toggleAll,
    refresh: jest.fn(),
    ...overrides,
  });

const MIXED = [
  makePreference('lesson_reminder_24h', true),
  makePreference('teacher_daily_summary', false),
  makePreference('calendar_conflict_alert', true),
  makePreference('admin_error_alert', true),
];

describe('NotificationPreferences — unsubscribe affordance', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows an unambiguous "Unsubscribe" link when all preferences are enabled', () => {
    hookState({ preferences: [makePreference('lesson_reminder_24h', true)] });
    renderWithIntl(<NotificationPreferences profileId="user-123" />);

    expect(
      screen.getByRole('button', { name: /unsubscribe from all notifications/i })
    ).toBeInTheDocument();
  });

  it('calls toggleAll(false) when clicked', async () => {
    hookState({ preferences: [makePreference('lesson_reminder_24h', true)] });
    renderWithIntl(<NotificationPreferences profileId="user-123" />);

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /unsubscribe from all notifications/i }));

    expect(toggleAll).toHaveBeenCalledWith(false);
  });

  it('hides the unsubscribe link once preferences are already disabled', () => {
    hookState({ preferences: [makePreference('lesson_reminder_24h', false)] });
    renderWithIntl(<NotificationPreferences profileId="user-123" />);

    expect(
      screen.queryByRole('button', { name: /unsubscribe from all notifications/i })
    ).not.toBeInTheDocument();
  });
});

describe('NotificationPreferences — types per role', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows a student only the types meant for students, and counts only those', () => {
    hookState({ preferences: MIXED });
    renderWithIntl(<NotificationPreferences profileId="u" roles={['student']} />);

    expect(screen.getByText('24h Lesson Reminders')).toBeInTheDocument();
    expect(screen.queryByText('Calendar Conflicts')).not.toBeInTheDocument();
    expect(screen.queryByText('System Errors')).not.toBeInTheDocument();
    expect(screen.getByText(/1 of 1 on/)).toBeInTheDocument();
  });

  it('shows a teacher the teacher types but not the admin-only one', () => {
    hookState({ preferences: MIXED });
    renderWithIntl(<NotificationPreferences profileId="u" roles={['teacher']} />);

    expect(screen.getByText('Calendar Conflicts')).toBeInTheDocument();
    expect(screen.queryByText('System Errors')).not.toBeInTheDocument();
    expect(screen.getByText(/2 of 3 on/)).toBeInTheDocument();
  });

  it('shows an admin every type', () => {
    hookState({ preferences: MIXED });
    renderWithIntl(<NotificationPreferences profileId="u" roles={['admin']} />);

    expect(screen.getByText('System Errors')).toBeInTheDocument();
    expect(screen.getByText(/3 of 4 on/)).toBeInTheDocument();
  });

  it('shows no per-row delivery-channel badge', () => {
    hookState({ preferences: MIXED });
    renderWithIntl(<NotificationPreferences profileId="u" roles={['admin']} />);

    expect(screen.queryByText('Email Only')).not.toBeInTheDocument();
  });
});

describe('NotificationPreferences — states', () => {
  beforeEach(() => jest.clearAllMocks());

  it('offers a retry when the list cannot be loaded', async () => {
    const refresh = jest.fn();
    hookState({ loadFailed: true, refresh });
    renderWithIntl(<NotificationPreferences profileId="u" />);

    expect(screen.getByText('Could not load notification preferences.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalled();
  });

  it('keeps the list and says so when a change could not be saved', () => {
    hookState({ preferences: [makePreference('lesson_reminder_24h', true)], saveFailed: true });
    renderWithIntl(<NotificationPreferences profileId="u" />);

    expect(screen.getByText(/The previous setting was restored/)).toBeInTheDocument();
    expect(screen.getByText('24h Lesson Reminders')).toBeInTheDocument();
  });

  it('shows a placeholder while loading', () => {
    hookState({ isLoading: true });
    renderWithIntl(<NotificationPreferences profileId="u" />);

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('says there is nothing to set when no type is visible', () => {
    hookState({ preferences: [makePreference('admin_error_alert', true)] });
    renderWithIntl(<NotificationPreferences profileId="u" roles={['student']} />);

    expect(screen.getByText('Nothing to set here.')).toBeInTheDocument();
  });
});
