/** Calendar integrations card: the sync-conflicts row shows how many wait for review. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CalendarIntegrations } from './CalendarIntegrations';

jest.mock('./CalendarIntegrations.Google', () => ({
  CalendarIntegrationsGoogle: () => <div />,
}));
jest.mock('./HistoricalCalendarSync', () => ({ HistoricalCalendarSync: () => <div /> }));

describe('CalendarIntegrations', () => {
  it('shows the pending conflicts count next to the conflicts link', () => {
    renderWithIntl(<CalendarIntegrations isGoogleConnected pendingConflictsCount={3} />);
    const badge = screen.getByTestId('pending-conflicts');
    expect(badge).toHaveTextContent('3');
    expect(badge).toHaveAttribute('aria-label', '3 Google conflicts — resolve');
  });

  it('shows no count when nothing waits for review', () => {
    renderWithIntl(<CalendarIntegrations isGoogleConnected pendingConflictsCount={0} />);
    expect(screen.queryByTestId('pending-conflicts')).not.toBeInTheDocument();
  });

  it('hides the conflicts row without a Google link', () => {
    renderWithIntl(<CalendarIntegrations isGoogleConnected={false} pendingConflictsCount={3} />);
    expect(screen.queryByTestId('pending-conflicts')).not.toBeInTheDocument();
  });
});
