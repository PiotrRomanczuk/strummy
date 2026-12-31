/**
 * StudentDetailRepertoire — teacher/admin repertoire status-override UI.
 * Verifies the audit fix for spec 05 item 2.2: the status <select> only renders
 * for staff viewers (canEdit) and, on change, calls updateRepertoireEntryAction
 * with the repertoire row id + { current_status }.
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import type { StudentRepertoireRow } from '@/lib/services/student-detail-queries';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: mockRefresh })),
}));

const mockUpdateRepertoireEntryAction = jest.fn();
jest.mock('@/app/actions/repertoire', () => ({
  updateRepertoireEntryAction: (...args: unknown[]) => mockUpdateRepertoireEntryAction(...args),
}));

import { StudentDetailRepertoire } from '@/components/users/student-detail/StudentDetail.Repertoire';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

const buildRow = (overrides: Partial<StudentRepertoireRow> = {}): StudentRepertoireRow => ({
  id: 'repertoire-1',
  songId: 'song-1',
  songTitle: 'Wonderwall',
  songAuthor: 'Oasis',
  status: 'to_learn',
  totalPracticeMinutes: 42,
  lastPracticedAt: null,
  ...overrides,
});

/** Radix Select needs pointer-capture and scrollIntoView, which jsdom lacks. */
const pickStage = async (name: RegExp) => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: /status for wonderwall/i }));
  await user.click(await screen.findByRole('option', { name }));
};

describe('StudentDetailRepertoire', () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
  });

  beforeEach(() => {
    mockUpdateRepertoireEntryAction.mockReset();
    mockRefresh.mockReset();
  });

  it('does not render the status select when canEdit is false', () => {
    render(<StudentDetailRepertoire repertoire={[buildRow()]} canEdit={false} />);

    expect(screen.getByText('Wonderwall')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    // Read-only label text is still shown
    expect(screen.getByText('To learn')).toBeInTheDocument();
  });

  it('keeps the page and says so when the connection is lost', async () => {
    mockUpdateRepertoireEntryAction.mockRejectedValue(new TypeError('Failed to fetch'));

    render(<StudentDetailRepertoire repertoire={[buildRow()]} canEdit={true} />);
    await pickStage(/mastered/i);

    expect(await screen.findByText('Could not save the repertoire entry.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /status for wonderwall/i })).toHaveTextContent(
      'To learn'
    );
  });

  it('renders the status select when canEdit is true and saves on change', async () => {
    mockUpdateRepertoireEntryAction.mockResolvedValue({ success: true });

    render(<StudentDetailRepertoire repertoire={[buildRow()]} canEdit={true} />);

    const select = screen.getByRole('combobox', { name: /status for wonderwall/i });
    expect(select).toBeInTheDocument();

    await pickStage(/mastered/i);

    await waitFor(() => {
      expect(mockUpdateRepertoireEntryAction).toHaveBeenCalledWith('repertoire-1', {
        current_status: 'mastered',
      });
    });

    await waitFor(() => {
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('reverts the selection and shows an error when the action fails', async () => {
    mockUpdateRepertoireEntryAction.mockResolvedValue({ error: 'forbidden' });

    render(<StudentDetailRepertoire repertoire={[buildRow()]} canEdit={true} />);

    await pickStage(/mastered/i);

    await waitFor(() => {
      expect(screen.getByText('You cannot change this repertoire entry.')).toBeInTheDocument();
    });
    expect(screen.getByRole('combobox', { name: /status for wonderwall/i })).toHaveTextContent(
      'To learn'
    );
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('renders the empty state when there is no repertoire', () => {
    render(<StudentDetailRepertoire repertoire={[]} canEdit={true} />);
    expect(screen.getByText('No songs assigned yet.')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
