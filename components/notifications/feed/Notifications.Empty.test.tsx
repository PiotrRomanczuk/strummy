import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { NotificationsFilterEmpty } from './Notifications.Empty';

describe('NotificationsFilterEmpty', () => {
  it('says the category is empty when every page is loaded', () => {
    renderWithIntl(<NotificationsFilterEmpty onShowAll={jest.fn()} />);
    expect(screen.getByText('Nothing in this category')).toBeInTheDocument();
  });

  it('points to older notifications while more pages exist (#3757)', () => {
    renderWithIntl(<NotificationsFilterEmpty onShowAll={jest.fn()} hasMore />);
    expect(
      screen.getByText('Nothing in this category among recent notifications')
    ).toBeInTheDocument();
    expect(screen.getByText('Load more to search older ones.')).toBeInTheDocument();
  });
});
