import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { toast } from 'sonner';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentStatusActions } from './AssignmentStatusActions';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: mockRefresh })),
}));

jest.mock('sonner', () => ({ toast: { success: jest.fn() } }));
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

    // A leaked cancel button has no label of its own, so the whole list is compared.
    expect(screen.getAllByRole('button')).toEqual([
      screen.getByRole('button', { name: 'Start working' }),
    ]);
  });

  it('limits a student to the student-safe targets', () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage={false} />
    );

    expect(screen.getAllByRole('button')).toEqual([
      screen.getByRole('button', { name: 'Mark complete' }),
    ]);
  });

  it('shows "no further actions" for a finished assignment', () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="completed" canManage={false} />
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/no further actions/i)).toBeInTheDocument();
  });

  it('lets the teacher take a completion back, without a floating button', async () => {
    mockUpdate.mockResolvedValue({ success: true, newStatus: 'in_progress' });
    const { rerender } = renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="completed" canManage />
    );

    const reopen = screen.getByRole('button', { name: 'Mark as not done' });
    expect(screen.getAllByRole('button')).toEqual([reopen]);
    expect(reopen).not.toHaveClass('max-md:fixed');
    await userEvent.click(reopen);
    expect(mockUpdate).toHaveBeenCalledWith('a1', 'in_progress', 'completed');
    expect(toast.success).toHaveBeenCalledWith('Assignment is open again');

    rerender(<AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage />);
    expect(reopen).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
  });

  it('asks a student before handing in, and "Not yet" changes nothing', async () => {
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(screen.getByText(/Only the teacher can take it back/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Not yet' }));

    expect(mockUpdate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mark complete' })).toHaveFocus()
    );
  });

  it('hands in once on a double click and says so', async () => {
    mockUpdate.mockResolvedValue({ success: true, newStatus: 'completed' });
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    const confirm = screen.getByRole('button', { name: 'Hand in' });
    // Both clicks land while the dialog is still on the page, as during its exit animation.
    act(() => {
      confirm.click();
      confirm.click();
    });

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Assignment handed in'));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(mockUpdate.mock.calls).toEqual([['a1', 'completed', 'in_progress']]);
    expect(document.body).not.toHaveFocus();
  });

  it('keeps the homework open in the address as soon as it asks', async () => {
    renderWithIntl(
      <AssignmentStatusActions
        assignmentId="a1"
        currentStatus="in_progress"
        canManage={false}
        pinHref="/dashboard/assignments?selected=a1"
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Not yet' }));
    expect(window.location.search).toBe('?selected=a1');
  });

  it('does not ask a teacher', async () => {
    mockUpdate.mockResolvedValue({ success: true, newStatus: 'completed' });
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="in_progress" canManage />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
    expect(mockUpdate).toHaveBeenCalledWith('a1', 'completed', 'in_progress');
  });

  it('moves to the next status and refreshes', async () => {
    mockUpdate.mockResolvedValue({ success: true, newStatus: 'in_progress' });
    renderWithIntl(
      <AssignmentStatusActions assignmentId="a1" currentStatus="not_started" canManage={false} />
    );

    await userEvent.click(screen.getByRole('button', { name: 'Start working' }));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith('a1', 'in_progress', 'not_started')
    );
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
    await userEvent.click(screen.getByRole('button', { name: 'Hand in' }));

    expect(toast.success).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent('Saving failed. Please try again.');
    expect(screen.getByRole('button', { name: 'Mark complete' })).toBeEnabled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
