/** The cards under the board: the chords of the key and the link to this view. */

import { act, fireEvent, screen } from '@testing-library/react';
import { useSearchParams } from 'next/navigation';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { Fretboard } from './Fretboard';

jest.mock('next/navigation', () => ({ useSearchParams: jest.fn() }));

const open = (query: string) => {
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as never);
  render(<Fretboard variant="public" />);
};

const setClipboard = (writeText?: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText && { writeText },
    configurable: true,
  });

describe('chords of the key', () => {
  // Every quality a scale can hold, augmented included.
  it.each([
    ['i', 'Am', 'Minor'],
    ['ii°', 'Bdim', 'Diminished'],
    ['III+', 'Caug', 'Augmented'],
    ['V', 'E', 'Major'],
    ['vii°', 'G#dim', 'Diminished'],
  ])('%s of A harmonic minor puts %s on the board', (roman, chord, quality) => {
    open('key=A&scale=harmonic_minor');
    fireEvent.click(screen.getByTestId(`fb-diatonic-${roman}`));
    expect(screen.getByTestId('fb-title')).toHaveTextContent(`${quality} · ${chord}`);
    expect(screen.getByTestId('fb-mode-chord')).toHaveAttribute('data-active', 'true');
  });

  it('lays the seven chords in rows on a phone, so the page does not grow wider', () => {
    open('key=A&scale=major');
    const row = screen.getByTestId('fb-diatonic-I').parentElement;
    expect(row).toHaveClass('grid-cols-4', 'sm:grid-cols-7');
    expect(row?.style.gridTemplateColumns).toBe('');
  });

  it('says why there are none for a pentatonic scale and for a chord', () => {
    open('key=A&scale=pentatonic_minor');
    expect(screen.getByTestId('fb-diatonic')).toHaveTextContent('no seven-degree harmonisation');
    fireEvent.click(screen.getByTestId('fb-mode-chord'));
    expect(screen.getByTestId('fb-diatonic')).toHaveTextContent('Switch to Scale mode');
  });
});

describe('copying the link', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    setClipboard(undefined);
  });

  const press = () => act(async () => void fireEvent.click(screen.getByTestId('fb-copy-link')));

  it('copies the full address of what is on the board, says so for two seconds', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    open('key=F%23&mode=chord&chord=minor7&intervals=1');

    await press();
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/fretboard?key=F%23&mode=chord&chord=minor7&intervals=1`
    );
    expect(screen.getByTestId('fb-copy-link')).toHaveTextContent('Copied');
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.getByTestId('fb-copy-link')).toHaveTextContent('Copy link');
  });

  it.each([
    ['the browser refuses', () => setClipboard(() => Promise.reject(new Error('denied')))],
    ['there is no clipboard (plain http)', () => setClipboard(undefined)],
  ])('never claims to have copied when %s', async (_, prepare) => {
    prepare();
    open('key=A');
    await press();
    expect(screen.getByTestId('fb-copy-link')).toHaveTextContent('Copy link');
  });
});
