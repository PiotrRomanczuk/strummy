import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import type { InAppNotification } from '@/lib/services/in-app-notification-service';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { NotificationsList } from './Notifications.List';

jest.mock('@/app/actions/in-app-notifications', () => ({
  markAllNotificationsAsRead: jest.fn().mockResolvedValue(true),
  markNotificationAsRead: jest.fn().mockResolvedValue(true),
  getInAppNotifications: jest.fn(),
}));

// Wed 2026-12-09 12:00 Warsaw
const NOW = new Date('2026-12-09T11:00:00Z');

const row = (id: string, createdAt: string, type: string, isRead = true): InAppNotification =>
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

const FEED = [
  row('a', '2026-12-09T10:00:00Z', 'lesson_reminder_24h'),
  row('b', '2026-12-08T10:00:00Z', 'assignment_completed'),
  row('c', '2026-11-20T10:00:00Z', 'welcome'),
];

const renderFeed = (items: InAppNotification[], pageSize = 30) =>
  renderWithIntl(
    <NotificationsList initialNotifications={items} userId="p1" now={NOW} pageSize={pageSize} />
  );

describe('Notifications feed: summary', () => {
  it('shows today and this week when the whole list is loaded', () => {
    renderFeed(FEED);
    expect(screen.getByText('today')).toBeInTheDocument();
    expect(screen.getByText('this week')).toBeInTheDocument();
  });

  it('hides both counters while more pages remain (the counts would be wrong)', () => {
    renderFeed(FEED, 3);
    expect(screen.queryByText('today')).not.toBeInTheDocument();
    expect(screen.queryByText('this week')).not.toBeInTheDocument();
    expect(screen.getByText('need you')).toBeInTheDocument();
  });
});

describe('Notifications feed: day groups and filter', () => {
  it('splits rows under Today / Earlier this week / Older', () => {
    renderFeed(FEED);
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Earlier this week' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Older' })).toBeInTheDocument();
  });

  it('filters by category and drops the empty groups', async () => {
    const user = userEvent.setup();
    renderFeed(FEED);
    await user.click(screen.getByRole('button', { name: 'Practice' }));
    expect(screen.getByRole('button', { name: 'Practice' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByText('Title b')).toBeInTheDocument();
    expect(screen.queryByText('Title a')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument();
  });

  it('offers "Show all" when a category is empty', async () => {
    const user = userEvent.setup();
    renderFeed([FEED[0]]);
    await user.click(screen.getByRole('button', { name: 'System' }));
    const empty = screen.getByRole('heading', { name: /Nothing in this category/i }).parentElement;
    expect(empty).not.toBeNull();
    await user.click(within(empty as HTMLElement).getByRole('button', { name: 'Show all' }));
    expect(screen.getByText('Title a')).toBeInTheDocument();
  });
});
