import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/app/actions/in-app-notifications';
import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { Notifications } from './Notifications';

jest.mock('@/app/actions/in-app-notifications', () => ({
  markAllNotificationsAsRead: jest.fn().mockResolvedValue(true),
  markNotificationAsRead: jest.fn().mockResolvedValue(true),
  getInAppNotifications: jest.fn(),
}));

// Wed 2026-12-09 12:00 Warsaw
const NOW = new Date('2026-12-09T11:00:00Z');

const row = (
  id: string,
  isRead: boolean,
  createdAt = '2026-12-09T10:00:00Z',
  type = 'lesson_reminder_24h'
): InAppNotification =>
  ({
    id,
    is_read: isRead,
    created_at: createdAt,
    notification_type: type,
    title: `Title ${id}`,
    body: `Body ${id}`,
    variant: 'default',
    action_url: null,
  }) as InAppNotification;

const renderPage = (notifications: InAppNotification[], unreadTotal?: number) =>
  renderWithIntl(
    <Notifications notifications={notifications} userId="p1" now={NOW} unreadTotal={unreadTotal} />
  );

describe('Notifications unread count', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the account-wide unread total, the same number the bell shows', () => {
    renderPage([row('a', false), row('b', false)], 519);
    expect(screen.getByText(/519 unread/)).toBeInTheDocument();
  });

  it('counts the loaded rows when no total is given', () => {
    renderPage([row('a', false), row('b', true)]);
    expect(screen.getByText(/1 unread/)).toBeInTheDocument();
  });

  it('shows "all caught up" and no mark-all button when nothing is unread', () => {
    renderPage([row('a', true)], 0);
    expect(screen.getByText('All caught up.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark all read/i })).not.toBeInTheDocument();
  });

  it('lowers the count right away when one row is marked read', async () => {
    const user = userEvent.setup();
    renderPage([row('a', false), row('b', false)], 5);
    await user.click(screen.getAllByRole('button', { name: /Mark read/i })[0]);
    await waitFor(() => expect(screen.getByText(/4 unread/)).toBeInTheDocument());
    expect(markNotificationAsRead).toHaveBeenCalledWith('a');
  });

  it('rolls the optimistic mark back when the action fails', async () => {
    const user = userEvent.setup();
    (markNotificationAsRead as jest.Mock).mockResolvedValueOnce(false);
    renderPage([row('a', false)], 1);
    await user.click(screen.getByRole('button', { name: /Mark read/i }));
    await waitFor(() => expect(screen.getByText(/1 unread/)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Mark read/i })).toBeInTheDocument();
  });

  it('marks everything read, optimistically, and hides the button', async () => {
    const user = userEvent.setup();
    renderPage([row('a', false), row('b', false)], 2);
    await user.click(screen.getByRole('button', { name: /Mark all read/i }));
    expect(markAllNotificationsAsRead).toHaveBeenCalledWith('p1');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Mark all read/i })).not.toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: /Mark read/i })).not.toBeInTheDocument();
  });
});
