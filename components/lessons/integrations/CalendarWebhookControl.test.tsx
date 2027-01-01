/** Real-time sync switch: starts from the server's state and registers the channel once. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CalendarWebhookControl } from './CalendarWebhookControl';

const mockEnable = jest.fn();
jest.mock('@/app/actions/calendar-webhook', () => ({
  enableCalendarWebhook: (...args: unknown[]) => mockEnable(...args),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

describe('CalendarWebhookControl', () => {
  beforeEach(() => jest.clearAllMocks());

  it('starts on and locked when a channel is already active', () => {
    renderWithIntl(<CalendarWebhookControl initialEnabled />);
    const toggle = screen.getByRole('switch');
    expect(toggle).toBeChecked();
    expect(toggle).toBeDisabled();
  });

  it('turning it on calls the action and stays on', async () => {
    mockEnable.mockResolvedValue({ success: true });
    renderWithIntl(<CalendarWebhookControl />);
    const toggle = screen.getByRole('switch');
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toBeChecked());
    expect(mockEnable).toHaveBeenCalledTimes(1);
  });

  it('shows the connect hint when Google is not linked', async () => {
    mockEnable.mockResolvedValue({ success: false, error: 'Google integration not found' });
    renderWithIntl(<CalendarWebhookControl />);
    fireEvent.click(screen.getByRole('switch'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('switch')).not.toBeChecked();
  });
});
