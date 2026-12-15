/** The lesson "Historia zmian" button opens the history dialog (#3736). */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { LessonHistoryButton } from './LessonDetail.HistoryButton';

describe('LessonHistoryButton', () => {
  it('renders its own trigger and opens the history', () => {
    renderPolish(
      <LessonHistoryButton
        history={[
          {
            id: 'h1',
            changeType: 'created',
            label: 'Created',
            changedAt: '2026-11-24T17:02:00.000Z',
          },
        ]}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Historia/ }));
    expect(screen.getByRole('heading', { name: 'Historia zmian' })).toBeInTheDocument();
    expect(screen.getByText('Utworzono')).toBeInTheDocument();
  });
});
