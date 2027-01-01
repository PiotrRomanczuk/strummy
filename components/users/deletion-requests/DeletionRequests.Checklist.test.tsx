import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { DeletionOutcome, DeletionRequest } from '@/lib/services/account-deletion.types';

import { DeletionRequests } from './DeletionRequests';

const mockUpdate = jest.fn();
jest.mock('@/app/actions/account-deletion-requests', () => ({
  carryOutDeletionRequest: jest.fn(),
  updateDeletionChecklist: (...args: unknown[]) => mockUpdate(...args),
}));
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const ID = '00000000-0000-4000-8000-000000000009';
// Invented people only: this repo is public.
const OUTCOME: DeletionOutcome = {
  profileId: ID,
  carriedOutByName: 'Anna Adminka',
  carriedOutAt: '2026-12-20T10:00:00Z',
  lessonsCancelled: 1,
  externalCopies: {
    avatarUrl: null,
    calendarEventIds: ['ev-1'],
    calcomBookingIds: [],
    infaktClientId: 'inf-7',
    transcriptExternalIds: [],
    driveFileIds: [],
  },
  checkedItems: ['calendar'],
  finishedAt: null,
};
const doneRow = (outcome: DeletionOutcome | null): DeletionRequest => ({
  profileId: ID,
  name: 'Usunięty użytkownik',
  email: null,
  requestedAt: '2026-11-01T10:00:00Z',
  dueAt: '2026-12-01T10:00:00Z',
  daysLeft: -22,
  state: 'done',
  manualReason: null,
  outcome,
});
const render = (outcome: DeletionOutcome | null) =>
  renderWithIntl(
    <DeletionRequests
      list={{
        requests: [doneRow(outcome)],
        overdueCount: 0,
        openTruncated: false,
        doneTruncated: false,
      }}
    />
  );
const reopen = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Checklist' }));
  return { user, panel: await screen.findByTestId('deletion-result') };
};

beforeEach(() => jest.clearAllMocks());

describe('DeletionRequests checklist of a done request', () => {
  it('reopens the stored record from the row: who, when, lessons, copies and ticks', async () => {
    render(OUTCOME);
    const { panel } = await reopen();
    expect(panel).toHaveTextContent('Carried-out request');
    expect(panel).toHaveTextContent('Carried out by Anna Adminka on Dec 20, 2026.');
    expect(panel).toHaveTextContent('1 future lesson was cancelled.');
    expect(
      within(panel).getByRole('checkbox', { name: /Google Calendar events: ev-1/ })
    ).toBeChecked();
    expect(
      within(panel).getByRole('checkbox', {
        name: "inFakt client inf-7: keep the invoices; check only the client's contact data",
      })
    ).not.toBeChecked();
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(3);
    expect(
      within(panel).getByRole('button', { name: 'Mark the checklist as finished' })
    ).toBeDisabled();
  });

  it('gives a done row without a stored record no button', () => {
    render(null);
    expect(screen.queryByRole('button', { name: 'Checklist' })).not.toBeInTheDocument();
  });

  it('saves a tick, and finishes once every item is ticked', async () => {
    const all: DeletionOutcome = { ...OUTCOME, checkedItems: ['calendar', 'infakt', 'emails'] };
    mockUpdate
      .mockResolvedValueOnce({ outcome: { ...OUTCOME, checkedItems: ['calendar', 'infakt'] } })
      .mockResolvedValueOnce({ outcome: all })
      .mockResolvedValueOnce({
        outcome: {
          ...all,
          finishedAt: '2026-12-24T09:00:00Z',
          externalCopies: { ...OUTCOME.externalCopies, calendarEventIds: [], infaktClientId: null },
        },
      });
    render(OUTCOME);
    const { user, panel } = await reopen();
    await user.click(within(panel).getByRole('checkbox', { name: /inFakt/ }));
    expect(mockUpdate).toHaveBeenLastCalledWith({
      profileId: ID,
      change: { kind: 'tick', key: 'infakt', isChecked: true },
    });
    await user.click(within(panel).getByRole('checkbox', { name: /E-mails already sent/ }));
    const finish = within(panel).getByRole('button', { name: 'Mark the checklist as finished' });
    await waitFor(() => expect(finish).toBeEnabled());
    await user.click(finish);
    expect(mockUpdate).toHaveBeenLastCalledWith({ profileId: ID, change: { kind: 'finish' } });
    expect(
      await within(panel).findByText(/Checklist finished on Dec 24, 2026/)
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('puts the tick back and says so when saving fails or no answer comes', async () => {
    mockUpdate.mockResolvedValueOnce({ error: 'failed' }).mockRejectedValueOnce(new Error('down'));
    render(OUTCOME);
    const { user, panel } = await reopen();
    const box = within(panel).getByRole('checkbox', { name: /inFakt/ });
    await user.click(box);
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'someone else changed this checklist meanwhile. The list was reloaded'
    );
    expect(box).not.toBeChecked();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await user.click(box);
    expect(await within(panel).findByRole('alert')).toHaveTextContent('No answer came back.');
    expect(box).not.toBeChecked();
    expect(box).toBeEnabled();
  });

  it('shows the fresh record from the list: reopened after ticks, the ticks are there', async () => {
    const list = (outcome: DeletionOutcome) => ({
      requests: [doneRow(outcome)],
      overdueCount: 0,
      openTruncated: false,
      doneTruncated: false,
    });
    const view = renderWithIntl(<DeletionRequests list={list(OUTCOME)} />);
    const { user, panel } = await reopen();
    // Another save (or another admin) stored infakt; the page re-reads the list.
    view.rerender(
      <DeletionRequests list={list({ ...OUTCOME, checkedItems: ['calendar', 'infakt'] })} />
    );
    expect(within(panel).getByRole('checkbox', { name: /inFakt/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    const again = await reopen();
    expect(within(again.panel).getByRole('checkbox', { name: /inFakt/ })).toBeChecked();
    expect(within(again.panel).getByRole('checkbox', { name: /Google Calendar/ })).toBeChecked();
    // One more tick sends only that change, never the list the screen holds.
    mockUpdate.mockResolvedValueOnce({
      outcome: { ...OUTCOME, checkedItems: ['calendar', 'infakt', 'emails'] },
    });
    await again.user.click(within(again.panel).getByRole('checkbox', { name: /E-mails/ }));
    expect(mockUpdate).toHaveBeenCalledWith({
      profileId: ID,
      change: { kind: 'tick', key: 'emails', isChecked: true },
    });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('disables the boxes while a save runs', async () => {
    let release: (value: unknown) => void = () => {};
    mockUpdate.mockReturnValue(new Promise((resolve) => (release = resolve)));
    render(OUTCOME);
    const { user, panel } = await reopen();
    await user.click(within(panel).getByRole('checkbox', { name: /inFakt/ }));
    expect(within(panel).getByRole('checkbox', { name: /E-mails/ })).toBeDisabled();
    await act(async () =>
      release({ outcome: { ...OUTCOME, checkedItems: ['calendar', 'infakt'] } })
    );
    expect(within(panel).getByRole('checkbox', { name: /E-mails/ })).toBeEnabled();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('shows a finished checklist without boxes, and in Polish', async () => {
    renderPolish(
      <DeletionRequests
        list={{
          requests: [
            doneRow({ ...OUTCOME, carriedOutByName: null, finishedAt: '2026-12-24T09:00:00Z' }),
          ],
          overdueCount: 0,
          openTruncated: false,
          doneTruncated: false,
        }}
      />
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Lista kontrolna' }));
    const panel = await screen.findByTestId('deletion-result');
    expect(panel).toHaveTextContent('Wykonana prośba');
    expect(panel).toHaveTextContent('Lista kontrolna zamknięta');
    expect(within(panel).queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
