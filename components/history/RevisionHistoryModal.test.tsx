/** "Historia zmian": a Polish timeline without a data diff; empty state. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { RevisionHistoryModal, type RevisionHistoryEntry } from './RevisionHistoryModal';

const open = (history: RevisionHistoryEntry[]) => {
  renderPolish(
    <RevisionHistoryModal
      history={history}
      triggerButton={<button type="button">Historia</button>}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Historia' }));
};

describe('RevisionHistoryModal', () => {
  it('says "Brak historii zmian." when there is nothing', () => {
    open([]);
    expect(screen.getByRole('heading', { name: 'Historia zmian' })).toBeInTheDocument();
    expect(screen.getByText('Brak historii zmian.')).toBeInTheDocument();
  });

  it('lists changes with author and Polish date, and no JSON diff', () => {
    open([
      {
        id: 'h2',
        changeType: 'status_changed',
        label: 'Status changed to completed',
        changedAt: '2026-12-01T16:50:00.000Z',
        changedByName: 'Piotr Romańczuk',
        previousData: { status: 'SCHEDULED' },
        newData: { status: 'COMPLETED' },
      },
      { id: 'h1', changeType: 'created', label: 'Created', changedAt: '2026-11-24T17:02:00.000Z' },
    ]);
    expect(screen.getByText('Status: Zaplanowana → Zakończona')).toBeInTheDocument();
    expect(screen.getByText('Utworzono')).toBeInTheDocument();
    expect(screen.getByText(/Piotr Romańczuk · 1 gru 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/"status"/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zamknij' })).toBeInTheDocument();
  });

  it('keeps the query label for a change type it does not know', () => {
    open([
      {
        id: 'h3',
        changeType: 'rescheduled',
        label: 'rescheduled',
        changedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    expect(screen.getByText('rescheduled')).toBeInTheDocument();
  });
});
