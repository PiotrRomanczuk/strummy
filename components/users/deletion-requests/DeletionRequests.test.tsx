import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { DeletionRequest, DeletionRequestList } from '@/lib/services/account-deletion.types';

import { DeletionRequests } from './DeletionRequests';
import { checklistItems, isConfirmWord } from './deletion-requests.helpers';

const mockCarryOut = jest.fn();
jest.mock('@/app/actions/account-deletion-requests', () => ({
  carryOutDeletionRequest: (...args: unknown[]) => mockCarryOut(...args),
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
  ...over,
});
const list = (requests: DeletionRequest[], overdueCount = 0): DeletionRequestList => ({
  requests,
  overdueCount,
});
const COPIES = {
  avatarUrl: null,
  calendarEventIds: ['ev-1', 'ev-2'],
  calcomBookingIds: ['bk-1'],
  infaktClientId: null,
  transcriptExternalIds: [],
  driveFileIds: [],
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
    mockCarryOut.mockResolvedValue({
      result: { status: 'anonymized', lessonsCancelled: 2, externalCopies: COPIES },
    });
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
    mockCarryOut.mockResolvedValue({ result: { status: 'already_anonymized' } });
    renderWithIntl(<DeletionRequests list={list([request({})], 1)} />);
    const { user, dialog } = await openConfirm();
    await user.type(within(dialog).getByRole('textbox'), 'DELETE');
    await user.click(within(dialog).getByRole('button', { name: 'Carry out' }));
    expect(await screen.findByTestId('deletion-result')).toHaveTextContent(
      'This request had already been carried out. Nothing changed.'
    );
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
