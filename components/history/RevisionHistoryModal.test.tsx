/** "Historia zmian": a Polish timeline without a data diff; empty state. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { formatLessonDateTime } from '@/components/lessons/lesson-format.helpers';
import { RevisionHistoryModal, type RevisionHistoryEntry } from './RevisionHistoryModal';

/** The hour depends on the zone of the machine that runs the test. */
const at = (iso: string) => formatLessonDateTime(iso, 'pl');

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

  // What the trigger on `lessons` writes (lib/testing/rls/lesson-status-history.rls.test.ts):
  // the label is the bare change type, in English.
  it.each([
    ['completed', { status: 'COMPLETED' }, 'Status: Zaplanowana → Zakończona'],
    ['cancelled', { status: 'CANCELLED' }, 'Status: Zaplanowana → Odwołana'],
    ['status_changed', { status: 'IN_PROGRESS' }, 'Status: Zaplanowana → W trakcie'],
    ['updated', { title: 'Etiuda' }, 'Zmieniono szczegóły'],
    [
      'rescheduled',
      { scheduled_at: '2032-07-05T16:30:00+00:00' },
      `Termin: ${at('2032-05-04T15:00:00+00:00')} → ${at('2032-07-05T16:30:00+00:00')}`,
    ],
    // One save that moves and cancels is named by the status.
    [
      'cancelled',
      { status: 'CANCELLED', scheduled_at: '2032-07-05T16:30:00+00:00' },
      'Status: Zaplanowana → Odwołana',
    ],
  ])('says in Polish what a "%s" change was', (changeType, change, text) => {
    const before = { status: 'SCHEDULED', scheduled_at: '2032-05-04T15:00:00+00:00', title: null };
    open([
      {
        id: 'h3',
        changeType,
        label: changeType.replace(/_/g, ' '),
        changedAt: '2032-05-01T10:00:00Z',
        previousData: before,
        newData: { ...before, ...change },
      },
    ]);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByText(changeType.replace(/_/g, ' '))).not.toBeInTheDocument();
  });

  it.each([
    ['a change type it does not know', 'merged', {}],
    ['a moved lesson without its times', 'rescheduled', {}],
    ['a status change without a status', 'completed', { title: 'Etiuda' }],
  ])('keeps the query label for %s', (_what, label, newData) => {
    open([{ id: 'h4', changeType: label, label, changedAt: '2026-12-01T10:00:00Z', newData }]);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
