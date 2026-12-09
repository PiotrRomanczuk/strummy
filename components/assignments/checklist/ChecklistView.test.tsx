import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChecklistView } from './ChecklistView';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: mockRefresh })),
}));

const mockToggle = jest.fn();
jest.mock('@/app/actions/assignment-checklist', () => ({
  toggleChecklistItemAction: (...args: unknown[]) => mockToggle(...args),
}));

const items = [
  { id: 'c1', text: 'Left hand only', done: false },
  { id: 'c2', text: 'With metronome', done: true },
];

describe('ChecklistView', () => {
  beforeEach(() => jest.clearAllMocks());

  it('ticks a step and refreshes on success', async () => {
    mockToggle.mockResolvedValue({ success: true });
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Left hand only' }));

    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).toBeChecked();
    await waitFor(() => expect(mockToggle).toHaveBeenCalledWith('a1', 'c1', true));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(screen.getByText('2 / 2 done · 100%')).toBeInTheDocument();
  });

  it('undoes the tick and says so when saving fails', async () => {
    mockToggle.mockResolvedValue({ error: 'failed' });
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Left hand only' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/tick was undone/i);
    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).not.toBeChecked();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('keeps the steps read-only without permission', () => {
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle={false} />);

    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).toBeDisabled();
  });
});
