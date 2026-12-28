import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentStatusActions } from './AssignmentStatusActions';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: mockRefresh })),
}));

const mockUpdate = jest.fn();
jest.mock('@/app/actions/assignment-status', () => ({
  updateAssignmentStatusAction: (...args: unknown[]) => mockUpdate(...args),
}));

describe('AssignmentStatusActions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('offers the allowed next steps and never a cancel button', () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="not_started" canManage />
    );

    expect(screen.getByRole('button', { name: 'Start working' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
  });

  it('limits a student to the student-safe targets', () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage={false} />
    );

    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeInTheDocument();
  });

  it('shows "no further actions" for a finished assignment', () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="completed" canManage={false} />
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/no further actions/i)).toBeInTheDocument();
  });

  it('moves to the next status and refreshes', async () => {
    mockUpdate.mockResolvedValue({ success: true, newStatus: 'in_progress' });
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="not_started" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Start working' }));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('a1', 'in_progress'));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it('shows the translated message for an error code', async () => {
    mockUpdate.mockResolvedValue({ error: 'invalid_transition' });
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="not_started" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Start working' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/isn.t possible/i);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('gives the button back and says so when the request never reaches the server', async () => {
    mockUpdate.mockRejectedValue(new Error('Failed to fetch'));
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Saving failed. Please try again.');
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeEnabled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
