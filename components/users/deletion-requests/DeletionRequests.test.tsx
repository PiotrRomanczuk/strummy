import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import type {
  DeletionOutcome,
  DeletionRequest,
  DeletionRequestList,
} from '@/lib/services/account-deletion.types';

import { DeletionRequests } from './DeletionRequests';
import { checklistItems, isConfirmWord } from './deletion-requests.helpers';

const mockCarryOut = jest.fn();
const mockUpdate = jest.fn();
jest.mock('@/app/actions/account-deletion-requests', () => ({
  carryOutDeletionRequest: (...args: unknown[]) => mockCarryOut(...args),
  updateDeletionChecklist: (...args: unknown[]) => mockUpdate(...args),
}));
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

// Invented people only: this repo is public.
const request = (over: Partial<DeletionRequest>): DeletionRequest => ({
  profileId: '00000000-0000-4000-8000-000000000001',
  name: 'Ola Testowa',
  email: 'ola@example.com',
  requestedAt: '2026-11-01T10:00:00Z',
  dueAt: '2026-12-01T10:00:00Z',
  daysLeft: -22,
  state: 'due',
  manualReason: null,
  outcome: null,
  ...over,
});
const list = (
  requests: DeletionRequest[],
  overdueCount = 0,
  over: Partial<DeletionRequestList> = {}
): DeletionRequestList => ({
  requests,
  overdueCount,
  openTruncated: false,
  doneTruncated: false,
  ...over,
});
const COPIES = {
  avatarUrl: null,
  calendarEventIds: ['ev-1', 'ev-2'],
  calcomBookingIds: ['bk-1'],
  infaktClientId: null,
  transcriptExternalIds: [],
  driveFileIds: [],
};
const OUTCOME: DeletionOutcome = {
  profileId: '00000000-0000-4000-8000-000000000001',
  carriedOutByName: null,
  carriedOutAt: '2026-12-23T10:00:00Z',
  lessonsCancelled: 2,
  externalCopies: COPIES,
  checkedItems: [],
  finishedAt: null,
};
/** Resolves only when `release` is called: the call is still running until then. */
const pending = () => {
  let release: (value: unknown) => void = () => {};
  const promise = new Promise((resolve) => (release = resolve));
  return { promise, release };
};
const typeAndSubmit = async () => {
  const { user, dialog } = await openConfirm();
  await user.type(within(dialog).getByRole('textbox'), 'DELETE');
  const submit = within(dialog).getByRole('button', { name: 'Carry out' });
  await user.click(submit);
  return { user, dialog, submit };
};

beforeEach(() => jest.clearAllMocks());

const openConfirm = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Carry out' }));
  return { user, dialog: await screen.findByRole('alertdialog') };
};

describe('DeletionRequests', () => {
  it('shows the empty state and no alert when there are no requests', () => {
    renderWithIntl(<DeletionRequests list={list([])} />);
    expect(screen.getByText('No deletion requests')).toBeInTheDocument();
    expect(screen.queryByTestId('deletion-overdue')).not.toBeInTheDocument();
  });

  it('says so when the list could not be read', () => {
    renderWithIntl(<DeletionRequests list={null} />);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });

  it('shows an alert when an open request is past its term', () => {
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    expect(screen.getByTestId('deletion-overdue')).toHaveTextContent(
      '1 request has passed the 30-day term and is still open.'
    );
    expect(screen.getByText('22 days past the term')).toBeInTheDocument();
  });

  it('gives a waiting request its date and no button', () => {
    renderWithIntl(<DeletionRequests list={list([request({ state: 'waiting', daysLeft: 5 })])} />);
    expect(screen.getByText('5 days left')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Carry out' })).not.toBeInTheDocument();
  });

  it('shows manual handling with the reason and no button', () => {
    renderWithIntl(
      <DeletionRequests
        list={list([request({ state: 'manual', manualReason: 'teacher_or_admin' })], 1)}
      />
    );
    const row = screen.getByTestId('deletion-request-00000000-0000-4000-8000-000000000001');
    expect(within(row).getAllByText('Manual handling').length).toBeGreaterThan(0);
    expect(
      within(row).getAllByText('Teacher or administrator account: handle by hand.').length
    ).toBeGreaterThan(0);
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('runs only after the confirmation word is typed, then shows the checklist', async () => {
    mockCarryOut.mockResolvedValue({ result: { status: 'anonymized', outcome: OUTCOME } });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog } = await openConfirm();
    const submit = within(dialog).getByRole('button', { name: 'Carry out' });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'delete');
    await user.click(submit);

    await waitFor(() =>
      expect(mockCarryOut).toHaveBeenCalledWith({
        profileId: '00000000-0000-4000-8000-000000000001',
      })
    );
    const result = await screen.findByTestId('deletion-result');
    expect(result).toHaveTextContent('2 future lessons were cancelled.');
    expect(result).toHaveTextContent('remove the student from the whole recurring series');
    expect(within(result).getByText('Google Calendar events: ev-1, ev-2')).toBeInTheDocument();
    expect(within(result).getByText('Cal.com bookings: bk-1')).toBeInTheDocument();
    expect(within(result).getAllByRole('checkbox')).toHaveLength(3);
    expect(mockRefresh).toHaveBeenCalled();
    await user.click(within(result).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('deletion-result')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with a fixed message on a lock timeout', async () => {
    mockCarryOut.mockResolvedValue({ error: 'busy' });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog } = await openConfirm();
    await user.type(within(dialog).getByRole('textbox'), 'DELETE');
    await user.click(within(dialog).getByRole('button', { name: 'Carry out' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The database is busy. Try again in a moment.'
    );
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('shows an already carried out request as done, not as an error', async () => {
    mockCarryOut.mockResolvedValue({
      result: { status: 'already_anonymized', outcome: { ...OUTCOME, checkedItems: ['calendar'] } },
    });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    await typeAndSubmit();
    const result = await screen.findByTestId('deletion-result');
    expect(result).toHaveTextContent('This request had already been carried out. Nothing changed.');
    // The stored checklist comes back with the admin's earlier tick.
    expect(within(result).getByRole('checkbox', { name: /Google Calendar/ })).toBeChecked();
  });

  it('says so when a repeat has no stored record', async () => {
    mockCarryOut.mockResolvedValue({ result: { status: 'already_anonymized', outcome: null } });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    await typeAndSubmit();
    expect(await screen.findByTestId('deletion-result')).toHaveTextContent(
      'No record of this request is stored'
    );
  });

  it('unfreezes on a thrown call and tells the admin to refresh and check the row', async () => {
    mockCarryOut.mockRejectedValue(new Error('network down'));
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog, submit } = await typeAndSubmit();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'No answer came back. The request may have been carried out. Refresh the page and check this row'
    );
    expect(submit).toHaveTextContent('Carry out');
    expect(submit).toBeEnabled();
    expect(mockRefresh).toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('does not claim that nothing changed when the outcome is unknown', async () => {
    mockCarryOut.mockResolvedValue({ error: 'failed' });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { dialog } = await typeAndSubmit();
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('It is not certain whether the request was carried out.');
    expect(alert).not.toHaveTextContent('Nothing was changed');
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('says nothing changed only for a refusal the database proves', async () => {
    mockCarryOut.mockResolvedValue({ error: 'grace_period_not_over' });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { dialog } = await typeAndSubmit();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nothing was changed.');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('sends one call however often the button is pressed, and Escape waits', async () => {
    const call = pending();
    mockCarryOut.mockReturnValue(call.promise);
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog, submit } = await typeAndSubmit();
    expect(submit).toHaveTextContent('Working…');
    await user.click(submit);
    fireEvent.click(submit);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox')).toHaveValue('DELETE');
    expect(mockCarryOut).toHaveBeenCalledTimes(1);
    await act(async () => call.release({ error: 'busy' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The database is busy.');
  });

  it('notes when the open or the done list is cut', () => {
    renderWithIntl(
      <DeletionRequests
        list={list([request({})], 250, { openTruncated: true, doneTruncated: true })}
      />
    );
    expect(screen.getByTestId('deletion-open-truncated')).toHaveTextContent(
      'More open requests exist than this list shows.'
    );
    expect(screen.getByTestId('deletion-done-truncated')).toBeInTheDocument();
    expect(screen.getByTestId('deletion-overdue')).toHaveTextContent('250 requests have passed');
  });

  it('cancels without calling the action', async () => {
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog } = await openConfirm();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(mockCarryOut).not.toHaveBeenCalled();
  });

  it('renders in Polish with the Polish confirmation word', async () => {
    renderPolish(<DeletionRequests list={list([request({ name: null })], 1)} />);
    expect(screen.getByText('Prośby o usunięcie konta')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Wykonaj' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByLabelText('Wpisz USUŃ, aby potwierdzić')).toBeInTheDocument();
  });
});

describe('deletion-requests helpers', () => {
  it('compares the confirmation word ignoring case and spaces', () => {
    expect(isConfirmWord('  usuń ', 'USUŃ')).toBe(true);
    expect(isConfirmWord('USU', 'USUŃ')).toBe(false);
  });

  it('lists only the copies that exist, and always the sent e-mails', () => {
    const items = checklistItems({
      ...COPIES,
      calcomBookingIds: [],
      avatarUrl: 'https://files.example/a.png',
      infaktClientId: 'inf-1',
    });
    expect(items.map((i) => i.key)).toEqual(['calendar', 'infakt', 'avatar', 'emails']);
  });
});
