import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongCardTransport } from './SongCardView.Transport';

const base = {
  time: 5,
  duration: 125,
  where: 'Verse 1 · bar 1',
  isPlaying: false,
  canPlay: true,
  onToggle: jest.fn(),
  tempo: <span>tempo</span>,
  isLooping: false,
  onLoop: jest.fn(),
};

describe('SongCardTransport', () => {
  it('has no "more" button when there is no link and no exercise', () => {
    renderWithIntl(<SongCardTransport {...base} link={null} />);
    expect(screen.queryByRole('button', { name: /more options/i })).not.toBeInTheDocument();
  });

  it('keeps the teacher link behind the "more" button on a phone', () => {
    renderWithIntl(<SongCardTransport {...base} link="/card?part=1" exercise={<i>save</i>} />);
    const more = screen.getByRole('button', { name: /more options/i });
    const link = screen.getByRole('button', { name: /link/i, hidden: true });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(link.closest('div')).toHaveClass('max-md:hidden');
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(link.closest('div')).not.toHaveClass('max-md:hidden');
    expect(screen.getByText('save')).toBeInTheDocument();
  });
});
