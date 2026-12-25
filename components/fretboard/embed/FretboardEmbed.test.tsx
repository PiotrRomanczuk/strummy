/** A board embedded in a theory chapter: opens the chapter's view and leaves the page URL alone. */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { useSearchParams } from 'next/navigation';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { FretboardEmbed } from './FretboardEmbed';

jest.mock('next/navigation', () => ({ useSearchParams: jest.fn() }));

const QUERY = '?key=F&mode=scale&scale=lydian&intervals=1';

describe('FretboardEmbed', () => {
  beforeEach(() => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('key=C&other=1'));
  });

  it('shows the view from its own query, not from the page URL', () => {
    render(<FretboardEmbed query={QUERY} />);
    expect(screen.getByTestId('fb-embed-title')).toHaveTextContent('F');
    // B on the high e string, fret 7: the Lydian #4, labelled as an interval.
    expect(screen.getByTestId('fb-cell-0-7')).toHaveTextContent('#4');
    expect(screen.getByTestId('fb-embed-intervals')).toHaveAttribute('aria-pressed', 'true');
  });

  it('never rewrites the page URL, even when switched', async () => {
    const replace = jest.spyOn(window.history, 'replaceState');
    const user = userEvent.setup();
    render(<FretboardEmbed query={QUERY} />);
    await user.click(screen.getByTestId('fb-embed-intervals'));
    expect(screen.getByTestId('fb-cell-0-7')).toHaveTextContent('B');
    expect(replace).not.toHaveBeenCalled();
    replace.mockRestore();
  });

  it('opens the same view in the full fretboard', () => {
    render(<FretboardEmbed query={QUERY} />);
    expect(screen.getByTestId('fb-embed-open')).toHaveAttribute(
      'href',
      '/dashboard/fretboard?key=F&mode=scale&scale=lydian&intervals=1'
    );
  });

  it('shows a chord with its name, and no scale formula', () => {
    render(<FretboardEmbed query="?key=A%23&mode=chord&chord=minor7" />);
    expect(screen.getByTestId('fb-embed-title')).toHaveTextContent('Bb · Minor 7th');
    expect(screen.queryByText(/^[WH]+(-[WH]+)+$/)).not.toBeInTheDocument();
    expect(screen.getByTestId('fb-embed-play')).toBeEnabled();
  });

  it('has nothing to play or to name by interval on a bare neck', () => {
    render(<FretboardEmbed query="?key=C&mode=off" />);
    expect(screen.getByTestId('fb-embed-title')).toHaveTextContent('Chromatic');
    expect(screen.getByTestId('fb-embed-play')).toBeDisabled();
    expect(screen.queryByTestId('fb-embed-intervals')).not.toBeInTheDocument();
  });

  it('plays the chapter’s position from its lowest root and stops', async () => {
    const user = userEvent.setup();
    render(<FretboardEmbed query="?key=A&mode=scale&scale=pentatonic_minor&caged=E&position=1" />);
    const play = screen.getByTestId('fb-embed-play');
    await user.click(play);
    expect(play).toHaveAttribute('aria-pressed', 'true');
    // A on the low E string, fret 5.
    expect(screen.getByTestId('fb-cell-5-5').querySelector('animate')).not.toBeNull();
    await user.click(play);
    expect(play).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('animate')).toBeNull();
  });

  it('keeps two boards of one chapter apart', async () => {
    const user = userEvent.setup();
    render(
      <>
        <FretboardEmbed query={QUERY} />
        <FretboardEmbed query="?key=C&mode=scale&scale=major" />
      </>
    );
    const [first, second] = screen.getAllByTestId('fb-embed-intervals');
    await user.click(second);
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(second).toHaveAttribute('aria-pressed', 'true');
    await user.click(first);
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(second).toHaveAttribute('aria-pressed', 'true');
  });
});
