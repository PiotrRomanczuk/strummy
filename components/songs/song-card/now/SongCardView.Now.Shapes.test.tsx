import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongCardNowShapes } from './SongCardView.Now.Shapes';

describe('SongCardNowShapes', () => {
  it('keeps every shape in the list, the current one marked', () => {
    renderWithIntl(<SongCardNowShapes chords={['Am', 'F']} current="F" />);
    const items = screen.getAllByRole('listitem', { hidden: true });
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveAttribute('aria-current', 'true');
  });

  it('opens the list from a button on a phone', () => {
    renderWithIntl(<SongCardNowShapes chords={['Am']} current="Am" />);
    const toggle = screen.getByRole('button', { name: /show chord shapes/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('list', { hidden: true })).toHaveClass('max-md:hidden');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /hide chord shapes/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(screen.getByRole('list', { hidden: true })).not.toHaveClass('max-md:hidden');
  });
});
