/** Google row of the integrations card: connect, sync switch and disconnect. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CalendarIntegrationsGoogle } from './CalendarIntegrations.Google';

const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));
const mockDisconnect = jest.fn();
jest.mock('@/app/dashboard/calendar-actions', () => ({
  disconnectGoogle: (...args: unknown[]) => mockDisconnect(...args),
}));
jest.mock('./CalendarWebhookControl', () => ({
  CalendarWebhookControl: ({ initialEnabled }: { initialEnabled: boolean }) => (
    <div data-testid="webhook" data-enabled={String(initialEnabled)} />
  ),
}));

describe('CalendarIntegrationsGoogle', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends a teacher without a link to the Google sign-in', () => {
    renderWithIntl(<CalendarIntegrationsGoogle isConnected={false} />);
    fireEvent.click(screen.getByRole('button'));
    expect(mockPush).toHaveBeenCalledWith('/api/auth/google');
    expect(screen.queryByTestId('webhook')).not.toBeInTheDocument();
  });

  it('offers no Connect button while the integration is dormant (#3738)', () => {
    renderWithIntl(<CalendarIntegrationsGoogle isConnected={false} canConnect={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/not available for new connections/i)).toBeInTheDocument();
  });

  it('passes the active channel state to the sync switch', () => {
    renderWithIntl(<CalendarIntegrationsGoogle isConnected isWebhookEnabled />);
    expect(screen.getByTestId('webhook')).toHaveAttribute('data-enabled', 'true');
  });

  it('refreshes the page after disconnecting', async () => {
    mockDisconnect.mockResolvedValue({ success: true });
    renderWithIntl(<CalendarIntegrationsGoogle isConnected />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it('shows the error when disconnecting fails', async () => {
    mockDisconnect.mockResolvedValue({ success: false, error: 'Nope' });
    renderWithIntl(<CalendarIntegrationsGoogle isConnected />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope');
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
