/**
 * IntegrationsSection — Google Calendar connect/disconnect card on
 * `/dashboard/settings`. Verifies the audit gap flagged in
 * `docs/app-blueprint/93-design-mockup-audit.md` ("Strummy - Settings
 * Integrations.html" row — no unit test existed for this component).
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ push: mockPush, refresh: mockRefresh })),
}));

const mockDisconnectGoogle = jest.fn();
jest.mock('@/app/dashboard/calendar-actions', () => ({
  disconnectGoogle: (...args: unknown[]) => mockDisconnectGoogle(...args),
}));

import { IntegrationsSection } from '@/components/settings/IntegrationsSection';

describe('IntegrationsSection', () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockRefresh.mockReset();
    mockDisconnectGoogle.mockReset();
  });

  it('renders the disconnected state with a Connect button', () => {
    renderWithIntl(<IntegrationsSection isGoogleConnected={false} />);

    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect Google Calendar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /disconnect/i })).not.toBeInTheDocument();
  });

  it('shows no Connect button while Google Calendar is dormant (#3738)', () => {
    renderWithIntl(<IntegrationsSection isGoogleConnected={false} canConnectGoogle={false} />);
    expect(screen.queryByRole('button', { name: /connect/i })).not.toBeInTheDocument();
    expect(screen.getByText('Not connected')).toBeInTheDocument();
  });

  it('links to the conflicts page when the sync has pending conflicts', () => {
    renderWithIntl(<IntegrationsSection isGoogleConnected={true} pendingConflictsCount={2} />);

    expect(screen.getByRole('link', { name: /2 Google conflicts/ })).toHaveAttribute(
      'href',
      '/dashboard/calendar/conflicts'
    );
  });

  it('shows no conflicts link for a zero or unknown count', () => {
    const { rerender } = renderWithIntl(
      <IntegrationsSection isGoogleConnected={true} pendingConflictsCount={0} />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    rerender(<IntegrationsSection isGoogleConnected={true} pendingConflictsCount={null} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders the connected state with a Disconnect button', () => {
    renderWithIntl(<IntegrationsSection isGoogleConnected={true} />);

    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /connect google calendar/i })
    ).not.toBeInTheDocument();
  });

  it('navigates to /api/auth/google and shows a pending label when Connect is clicked', () => {
    renderWithIntl(<IntegrationsSection isGoogleConnected={false} />);

    const connectButton = screen.getByRole('button', { name: 'Connect Google Calendar' });
    fireEvent.click(connectButton);

    expect(mockPush).toHaveBeenCalledWith('/api/auth/google');
    expect(screen.getByRole('button', { name: 'Connecting...' })).toBeDisabled();
  });

  it('calls disconnectGoogle and refreshes the router on success', async () => {
    mockDisconnectGoogle.mockResolvedValue({ success: true });

    renderWithIntl(<IntegrationsSection isGoogleConnected={true} />);

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));

    await waitFor(() => {
      expect(mockDisconnectGoogle).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled();
    });
    expect(screen.queryByText(/failed to disconnect/i)).not.toBeInTheDocument();
  });

  it('shows the returned error message when disconnectGoogle fails', async () => {
    mockDisconnectGoogle.mockResolvedValue({ success: false, error: 'Token revoke failed' });

    renderWithIntl(<IntegrationsSection isGoogleConnected={true} />);

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));

    await waitFor(() => {
      expect(screen.getByText('Token revoke failed')).toBeInTheDocument();
    });
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('falls back to a generic error message when the action fails without an error string', async () => {
    mockDisconnectGoogle.mockResolvedValue({ success: false });

    renderWithIntl(<IntegrationsSection isGoogleConnected={true} />);

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));

    await waitFor(() => {
      expect(screen.getByText('Failed to disconnect')).toBeInTheDocument();
    });
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
