/**
 * Component tests: Fretboard on a phone (< 768 px).
 *
 * The settings live in a bottom sheet opened from the title bar; the main view
 * keeps the neck, the notes row, the key grid and Play.
 *
 * @see components/fretboard/Fretboard.MobileBar.tsx
 * @see components/fretboard/Fretboard.Sheet.tsx
 */

import React from 'react';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useSearchParams } from 'next/navigation';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { Fretboard } from './Fretboard';

jest.mock('next/navigation', () => ({
  useSearchParams: jest.fn(),
}));

jest.mock('@/hooks/useMediaQuery', () => ({
  useMediaQuery: () => true,
}));

describe('Fretboard on a phone', () => {
  beforeEach(() => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
  });

  it('keeps the settings out of the main view until the sheet opens', () => {
    render(<Fretboard />);

    expect(screen.getByTestId('fb-board')).toBeInTheDocument();
    expect(screen.getByTestId('fb-key-C')).toBeInTheDocument();
    expect(screen.getByTestId('fb-play')).toBeInTheDocument();
    expect(screen.getByTestId('fb-controls-toggle')).toHaveAttribute('aria-expanded', 'false');

    expect(screen.queryByTestId('fb-controls')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fb-mode-chord')).not.toBeInTheDocument();
  });

  it('opens the sheet with every setting, applies a change live and closes with Done', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.click(screen.getByTestId('fb-controls-toggle'));

    const sheet = screen.getByRole('dialog');
    expect(screen.getByTestId('fb-controls-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(within(sheet).getByTestId('fb-mode-chord')).toBeInTheDocument();
    expect(within(sheet).getByTestId('fb-scale-select')).toBeInTheDocument();
    expect(within(sheet).getByTestId('fb-caged-E')).toBeInTheDocument();
    expect(within(sheet).getByTestId('fb-toggle-intervals')).toBeInTheDocument();
    expect(within(sheet).getByTestId('fb-style-mono')).toBeInTheDocument();
    // The Play button stays on the main view, one copy only.
    expect(screen.getAllByTestId('fb-play')).toHaveLength(1);

    await user.click(within(sheet).getByTestId('fb-style-mono'));
    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'mono');

    await user.click(within(sheet).getByTestId('fb-sheet-done'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'mono');
  });

  it('exposes the active notes as a readable list, root marked', () => {
    render(<Fretboard />);

    const list = within(screen.getByTestId('fb-mobile-notes')).getByRole('list');
    const tiles = within(list).getAllByRole('listitem');
    // Default view: A pentatonic minor, five tones, A is the root.
    expect(tiles).toHaveLength(5);
    expect(tiles[0]).toHaveTextContent('A');
    expect(tiles[0]).toHaveAttribute('data-root', 'true');
    expect(tiles[1]).toHaveAttribute('data-root', 'false');
  });

  it('names the chord on the neck in the title bar, and drops the notes row with the overlay', () => {
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams('key=F%23&mode=chord&chord=dominant7')
    );
    const { unmount } = render(<Fretboard />);
    expect(screen.getByTestId('fb-title')).toHaveTextContent('F# Dominant 7th');
    expect(screen.getAllByTestId('fb-mobile-note').map((tile) => tile.textContent)).toEqual([
      'F#',
      'A#',
      'C#',
      'E',
    ]);
    unmount();

    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('key=F%23&mode=off'));
    render(<Fretboard />);
    expect(screen.getByTestId('fb-title')).toHaveTextContent('F# Chromatic');
    expect(screen.queryByTestId('fb-mobile-notes')).not.toBeInTheDocument();
    expect(screen.getByTestId('fb-play')).toBeDisabled();
  });

  it('leaves the page heading to the public page around it', () => {
    render(<Fretboard variant="public" />);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByTestId('fb-title').tagName).toBe('H2');
  });
});
