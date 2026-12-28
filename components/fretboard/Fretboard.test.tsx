/**
 * Component tests: Fretboard (Fretboard Explorer)
 *
 * Renders the real component tree (Fretboard → Controls / Board / Insights /
 * InfoPanel, driven by the real useFretboardExplorer hook) instead of the
 * pure-logic-only coverage in fretboard.helpers.test.ts. Mirrors the
 * user-facing flows exercised by tests/e2e/teacher/fretboard.spec.ts, but at
 * the RTL/component level.
 *
 * Rendered through `renderWithIntl`, which pins the locale to English and
 * feeds it the real `messages/en.json` — whose values are verbatim the strings
 * that used to be hardcoded, so every assertion below reads the same as it did
 * before the tool was translated.
 *
 * @see components/fretboard/Fretboard.tsx
 * @see components/fretboard/useFretboardExplorer.ts
 */

import React from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useSearchParams } from 'next/navigation';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { Fretboard } from './Fretboard';

// The hook seeds state from useSearchParams() on first render. Override the
// global next/navigation mock (jest.setup.js) with a controllable jest.fn()
// so individual tests can seed a non-default URL (see "seeds initial state
// from the URL" below) — same pattern as app/(auth)/sign-in/page.test.tsx.
jest.mock('next/navigation', () => ({
  useSearchParams: jest.fn(),
}));

const mockUseSearchParams = useSearchParams as jest.Mock;

// jsdom has no WebAudio; the board's playback controls key off its presence.
// A no-op stub keeps them rendered (the audio graph itself is covered by
// fretboard-audio.helpers.test.ts).
const audioParam = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });

class AudioContextStub {
  currentTime = 0;
  state = 'running';
  destination = {};
  createOscillator() {
    return {
      frequency: audioParam(),
      connect: () => ({ connect: () => ({ connect() {} }) }),
      start() {},
      stop() {},
    };
  }
  createBiquadFilter() {
    return { frequency: audioParam(), connect: () => ({ connect() {} }) };
  }
  createGain() {
    return { gain: audioParam(), connect() {} };
  }
  resume() {}
  close() {}
}

describe('Fretboard', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'AudioContext', {
      value: AudioContextStub,
      configurable: true,
      writable: true,
    });
  });

  beforeEach(() => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
  });

  it('renders the default view: A pentatonic minor with a highlighted root', () => {
    render(<Fretboard />);

    expect(screen.getByTestId('fb-title')).toHaveTextContent('Pentatonic Minor');
    expect(screen.getByTestId('fb-mode-scale')).toHaveAttribute('data-active', 'true');

    // High-E string (row 0), fret 5 → A, the root of the default key.
    const rootCell = screen.getByTestId('fb-cell-0-5');
    expect(rootCell).toHaveAttribute('data-note', 'A');
    expect(rootCell).toHaveAttribute('data-root', 'true');
    expect(rootCell).toHaveAttribute('data-active', 'true');
    expect(rootCell).toHaveTextContent('A');

    // 6 strings × (open + 15 frets) = 96 interactive cells.
    expect(screen.getAllByTestId(/^fb-cell-/)).toHaveLength(96);
    // The open-string column is part of the board.
    expect(screen.getByTestId('fb-cell-0-0')).toHaveAttribute('data-note', 'E');

    expect(screen.getByTestId('fb-tapped')).toHaveTextContent('Tap a note to identify it.');
  });

  it('changing the key moves the root and overlay', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.click(screen.getByTestId('fb-key-C'));

    // C pentatonic minor: root C sits at high-E fret 8.
    const cRoot = screen.getByTestId('fb-cell-0-8');
    expect(cRoot).toHaveAttribute('data-note', 'C');
    expect(cRoot).toHaveAttribute('data-root', 'true');
    expect(cRoot).toHaveAttribute('data-active', 'true');

    // The former A root is no longer the root.
    expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-root', 'false');
  });

  it('sharp/flat toggle relabels the key buttons and notes outside a key', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    const cSharpKey = screen.getByTestId('fb-key-C#');
    expect(cSharpKey).toHaveTextContent('C#');

    await user.click(screen.getByTestId('fb-accidental-flat'));
    expect(cSharpKey).toHaveTextContent('Db');

    // With the overlay off no note belongs to a key: the toggle names them all.
    await user.click(screen.getByTestId('fb-mode-off'));
    const cSharpCell = screen.getByTestId('fb-cell-0-9');
    expect(cSharpCell).toHaveAttribute('data-note', 'C#');
    expect(cSharpCell).toHaveTextContent('Db');
  });

  it('writes scale notes the way the key does', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);
    await user.selectOptions(screen.getByTestId('fb-scale-select'), 'major');

    // A major has C#, whatever the toggle says.
    await user.click(screen.getByTestId('fb-accidental-flat'));
    expect(screen.getByTestId('fb-cell-0-9')).toHaveTextContent('C#');

    // F major has Bb: high e, fret 6.
    await user.click(screen.getByTestId('fb-key-F'));
    expect(screen.getByTestId('fb-cell-0-6')).toHaveAttribute('data-note', 'A#');
    expect(screen.getByTestId('fb-cell-0-6')).toHaveTextContent('Bb');
  });

  it('names intervals by scale degree: Lydian has a #4', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);
    await user.click(screen.getByTestId('fb-key-F'));
    await user.selectOptions(screen.getByTestId('fb-scale-select'), 'lydian');

    // B on the high e string, fret 7.
    expect(screen.getByTestId('fb-cell-0-7')).toHaveAttribute('data-interval', '#4');
    expect(screen.getByTestId('fb-scale-formula')).toHaveTextContent('R – 2 – 3 – #4 – 5 – 6 – 7');
  });

  it('switches to H names', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);
    await user.selectOptions(screen.getByTestId('fb-scale-select'), 'major');
    await user.click(screen.getByTestId('fb-toggle-naming-h'));

    // A major's second degree, B, is H: high e, fret 7.
    expect(screen.getByTestId('fb-cell-0-7')).toHaveTextContent('H');
  });

  it('selecting a different scale updates the board overlay and info panel', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.selectOptions(screen.getByTestId('fb-scale-select'), 'major');
    await user.click(screen.getByTestId('fb-key-C'));

    // C major contains C (active) but not C# (not active).
    expect(screen.getByTestId('fb-cell-0-8')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('fb-cell-0-9')).toHaveAttribute('data-active', 'false');
    expect(screen.getAllByTestId('fb-note-chip')).toHaveLength(7);
    expect(screen.getByTestId('fb-title')).toHaveTextContent('Major (Ionian)');
  });

  it('the quick scale buttons pick a scale without opening the dropdown', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.click(screen.getByTestId('fb-scale-blues'));

    expect(screen.getByTestId('fb-scale-select')).toHaveValue('blues');
    expect(screen.getByTestId('fb-title')).toHaveTextContent('Blues');
  });

  it('switching to chord mode reveals the chord grid and highlights chord tones', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.click(screen.getByTestId('fb-mode-chord'));

    expect(screen.getByTestId('fb-chord-minor')).toHaveAttribute('data-active', 'true');

    // Key is still A → A minor chord = A, C, E.
    expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-active', 'true'); // A
    expect(screen.getByTestId('fb-cell-0-8')).toHaveAttribute('data-active', 'true'); // C
    expect(screen.getByTestId('fb-cell-0-10')).toHaveAttribute('data-active', 'false'); // D
    expect(screen.getAllByTestId('fb-note-chip')).toHaveLength(3);
    expect(screen.getByTestId('fb-title')).toHaveTextContent('Minor · Am');

    await user.click(screen.getByTestId('fb-chord-major7'));
    expect(screen.getByTestId('fb-title')).toHaveTextContent('Major 7th · Amaj7');
    expect(screen.getAllByTestId('fb-note-chip')).toHaveLength(4);
  });

  it('show-intervals toggle swaps note names for interval names', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    const rootCell = screen.getByTestId('fb-cell-0-5');
    expect(rootCell).toHaveTextContent('A');

    await user.click(screen.getByTestId('fb-toggle-intervals'));

    expect(rootCell).toHaveTextContent('R');
  });

  it('hide-non-scale toggle hides notes outside the scale', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    const offScale = screen.getByTestId('fb-cell-0-1'); // F, not in A pentatonic minor
    expect(offScale).toHaveAttribute('data-hidden', 'false');

    await user.click(screen.getByTestId('fb-toggle-hide-nonscale'));

    expect(offScale).toHaveAttribute('data-hidden', 'true');
    expect(offScale).toHaveAttribute('tabindex', '-1');
    // In-scale notes remain visible.
    expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-hidden', 'false');
  });

  it('clicking a fret cell identifies the note', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    expect(screen.getByTestId('fb-tapped')).toHaveTextContent('Tap a note to identify it.');

    await user.click(screen.getByTestId('fb-cell-0-5'));

    const tapped = screen.getByTestId('fb-tapped');
    expect(tapped).toHaveTextContent('A');
    expect(tapped).toHaveTextContent('string 1');
    expect(tapped).toHaveTextContent('fret 5');

    // Open strings read as "open" rather than "fret 0".
    await user.click(screen.getByTestId('fb-cell-0-0'));
    expect(screen.getByTestId('fb-tapped')).toHaveTextContent('string 1 · open');
  });

  it('switching to "off" mode labels every note and clears the overlay', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    await user.click(screen.getByTestId('fb-mode-off'));

    expect(screen.queryByTestId('fb-scale-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('fb-chord-minor')).not.toBeInTheDocument();
    expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-active', 'false');
    // Off mode is the chromatic view: notes are still named on the neck.
    expect(screen.getByTestId('fb-cell-0-1')).toHaveTextContent('F');
    expect(screen.queryAllByTestId('fb-note-chip')).toHaveLength(0);
    expect(screen.getByText('No notes selected.')).toBeInTheDocument();
  });

  it('seeds initial state from the URL search params', () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams('key=C&mode=scale&scale=major&caged=E&style=studio')
    );

    render(<Fretboard />);

    expect(screen.getByTestId('fb-title')).toHaveTextContent('Major (Ionian)');
    expect(screen.getByTestId('fb-scale-select')).toHaveValue('major');
    expect(screen.getByTestId('fb-cell-0-8')).toHaveAttribute('data-root', 'true'); // C
    expect(screen.getByTestId('fb-caged-E')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'studio');
  });

  it.each(['scale=constructor', 'mode=chord&chord=toString'])(
    'draws the board for a link that names no real scale or chord (?%s)',
    (search) => {
      mockUseSearchParams.mockReturnValue(new URLSearchParams(search));
      render(<Fretboard variant="public" />);

      expect(screen.getAllByTestId(/^fb-cell-/)).toHaveLength(96);
      expect(screen.getAllByTestId('fb-note-chip').length).toBeGreaterThan(0);
    }
  );

  describe('CAGED overlay', () => {
    it('draws no zone until a shape is picked, then one per selection', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      expect(screen.queryAllByTestId(/^fb-caged-zone-/)).toHaveLength(0);

      await user.click(screen.getByTestId('fb-caged-E'));
      expect(screen.getAllByTestId(/^fb-caged-zone-/)).toHaveLength(1);
      expect(screen.getByTestId('fb-caged-zone-E')).toBeInTheDocument();

      await user.click(screen.getByTestId('fb-caged-all'));
      const zones = screen.getAllByTestId(/^fb-caged-zone-/);
      expect(zones.length).toBeGreaterThan(1);

      await user.click(screen.getByTestId('fb-caged-none'));
      expect(screen.queryAllByTestId(/^fb-caged-zone-/)).toHaveLength(0);
    });

    it('lists the shapes for the key and toggles one from the info rail', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      const cards = screen.getAllByTestId(/^fb-caged-card-/);
      expect(cards.length).toBeGreaterThan(0);
      expect(screen.getByTestId('fb-caged-count')).toHaveTextContent(`${cards.length} shapes`);

      await user.click(cards[0]);
      expect(cards[0]).toHaveAttribute('data-active', 'true');
      expect(screen.getAllByTestId(/^fb-caged-zone-/)).toHaveLength(1);

      await user.click(cards[0]);
      expect(cards[0]).toHaveAttribute('data-active', 'false');
    });
  });

  it('switches the board finish from the style control', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'engraved');

    await user.click(screen.getByTestId('fb-style-mono'));

    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'mono');
  });

  describe('under the board', () => {
    it('shows the diatonic chords of the key and loads one on click', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      // Pentatonic minor has no seven-degree harmony; a real scale does.
      expect(screen.queryByTestId('fb-diatonic-I')).not.toBeInTheDocument();
      await user.selectOptions(screen.getByTestId('fb-scale-select'), 'major');

      expect(screen.getByTestId('fb-diatonic-I')).toHaveTextContent('A');
      expect(screen.getByTestId('fb-diatonic-vii°')).toHaveTextContent('G#');

      await user.click(screen.getByTestId('fb-diatonic-vi'));

      expect(screen.getByTestId('fb-mode-chord')).toHaveAttribute('data-active', 'true');
      expect(screen.getByTestId('fb-title')).toHaveTextContent('F#m');
    });

    it('keeps the shareable link in step with the current view', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      expect(screen.getByTestId('fb-share-url')).toHaveTextContent(
        '/dashboard/fretboard?key=A&mode=scale&scale=pentatonic_minor'
      );

      await user.click(screen.getByTestId('fb-key-C'));
      await user.click(screen.getByTestId('fb-caged-G'));

      const link = screen.getByTestId('fb-share-url').textContent ?? '';
      expect(link).toContain('key=C');
      expect(link).toContain('caged=G');

      // The display switches travel too.
      await user.click(screen.getByTestId('fb-toggle-intervals'));
      await user.click(screen.getByTestId('fb-toggle-position-only'));
      await user.click(screen.getByTestId('fb-accidental-flat'));
      const shown = screen.getByTestId('fb-share-url').textContent ?? '';
      expect(shown).toContain('intervals=1');
      expect(shown).toContain('position=1');
      expect(shown).toContain('acc=flat');
    });

    it('opens a link with the display it was sent with', () => {
      mockUseSearchParams.mockReturnValue(
        new URLSearchParams('key=F&mode=scale&scale=major&caged=E&position=1&intervals=1&names=h')
      );
      render(<Fretboard />);

      expect(screen.getByTestId('fb-toggle-intervals')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('fb-toggle-position-only')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('fb-toggle-naming-h')).toHaveAttribute('aria-pressed', 'true');
      // F major's E shape spans frets 0–4: C on low E, fret 8, fades.
      expect(screen.getByTestId('fb-cell-5-8')).toHaveAttribute('data-outside-position', 'true');
      expect(screen.getByTestId('fb-cell-5-1')).toHaveAttribute('data-outside-position', 'false');
    });
  });

  it('starts and stops the scale walkthrough', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    const play = screen.getByTestId('fb-play');
    expect(play).toHaveAttribute('data-playing', 'false');

    await user.click(play);
    expect(play).toHaveAttribute('data-playing', 'true');
    expect(play).toHaveTextContent('Stop');

    await user.click(play);
    expect(play).toHaveAttribute('data-playing', 'false');
    expect(play).toHaveTextContent('Play notes');
  });

  it('plays the scale from the lowest root of its position', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    // A minor pentatonic, E shape: the walk starts on A, low E string, fret 5.
    await user.click(screen.getByTestId('fb-play'));
    expect(screen.getByTestId('fb-cell-5-5').querySelector('animate')).not.toBeNull();
    await user.click(screen.getByTestId('fb-play'));
  });

  it('fades everything outside the chosen position, and back', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);
    const toggle = screen.getByTestId('fb-toggle-position-only');

    // No shape was chosen: focusing starts from the E shape (frets 4–8).
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('fb-caged-zone-E')).toBeInTheDocument();
    expect(screen.getByTestId('fb-cell-5-5')).toHaveAttribute('data-outside-position', 'false');
    expect(screen.getByTestId('fb-cell-0-8')).toHaveAttribute('data-outside-position', 'false');
    // The open low E is a scale tone, but not in this position.
    expect(screen.getByTestId('fb-cell-5-0')).toHaveAttribute('data-outside-position', 'true');

    await user.click(toggle);
    expect(screen.getByTestId('fb-cell-5-0')).toHaveAttribute('data-outside-position', 'false');
  });

  // The E2E suite (tests/e2e/**/fretboard*.spec.ts) asserts on these exact
  // hooks and strings. They are cheap to check here and expensive to discover
  // broken on a runner, so the contract is pinned in both places.
  describe('contracts the E2E specs rely on', () => {
    it('labels every position for assistive tech, open strings included', () => {
      render(<Fretboard />);

      expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute(
        'aria-label',
        'A, root note, string 1 fret 5'
      );
      expect(screen.getByTestId('fb-cell-4-0')).toHaveAttribute(
        'aria-label',
        'A, root note, string 5 open'
      );
      expect(screen.getByTestId('fb-cell-0-1')).toHaveAttribute('aria-label', 'F, string 1 fret 1');
      expect(screen.getByTestId('fb-svg')).toHaveAttribute(
        'aria-label',
        'Guitar fretboard, 6 strings and 15 frets'
      );
    });

    it('describes how each position is drawn with data-marker', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-marker', 'root'); // A
      expect(screen.getByTestId('fb-cell-0-3')).toHaveAttribute('data-marker', 'active'); // G
      expect(screen.getByTestId('fb-cell-0-1')).toHaveAttribute('data-marker', 'dim'); // F

      await user.click(screen.getByTestId('fb-toggle-highlight-root'));
      expect(screen.getByTestId('fb-cell-0-5')).toHaveAttribute('data-marker', 'active');
      await user.click(screen.getByTestId('fb-toggle-highlight-root'));

      await user.click(screen.getByTestId('fb-toggle-hide-nonscale'));
      expect(screen.getByTestId('fb-cell-0-1')).toHaveAttribute('data-marker', 'hidden');
      await user.click(screen.getByTestId('fb-toggle-hide-nonscale'));

      await user.click(screen.getByTestId('fb-mode-off'));
      expect(screen.getByTestId('fb-cell-0-1')).toHaveAttribute('data-marker', 'chromatic');
    });

    it('names the CAGED thumbnails by their fret window, nut-first', () => {
      render(<Fretboard />);

      const cards = screen.getAllByTestId(/^fb-caged-card-/);
      expect(cards.map((card) => card.getAttribute('data-testid'))).toEqual([
        'fb-caged-card-A',
        'fb-caged-card-G',
        'fb-caged-card-E',
        'fb-caged-card-D',
        'fb-caged-card-C',
      ]);
      expect(screen.getByTestId('fb-mini-caged-E')).toHaveAttribute(
        'aria-label',
        'E shape, frets 4 to 8'
      );
      expect(screen.getByTestId('fb-caged-count')).toHaveTextContent('5 shapes');
    });

    it('offers every scale, chord and key the specs step through', () => {
      render(<Fretboard />);

      expect(screen.getAllByTestId(/^fb-key-/)).toHaveLength(12);
      expect(screen.getByTestId('fb-scale-select').querySelectorAll('option')).toHaveLength(12);
      for (const quick of ['major', 'natural_minor', 'pentatonic_minor', 'blues']) {
        expect(screen.getByTestId(`fb-scale-${quick}`)).toBeInTheDocument();
      }
    });

    it('spells out the diatonic degrees as testids', async () => {
      const user = userEvent.setup();
      render(<Fretboard />);

      await user.click(screen.getByTestId('fb-scale-major'));
      for (const roman of ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']) {
        expect(screen.getByTestId(`fb-diatonic-${roman}`)).toBeInTheDocument();
      }

      await user.click(screen.getByTestId('fb-scale-natural_minor'));
      expect(screen.getByTestId('fb-diatonic-ii°')).toHaveTextContent('B');
      expect(screen.getByTestId('fb-diatonic-VII')).toHaveTextContent('G');
    });

    it('publishes the transport readouts the playback spec reads', () => {
      render(<Fretboard />);

      expect(screen.getByTestId('fb-audio-state')).toHaveTextContent('Audio on');
      expect(screen.getByTestId('fb-bpm-value')).toHaveTextContent('120');
      expect(screen.getByTestId('fb-volume-value')).toHaveTextContent('70');
      expect(screen.getByTestId('fb-quiz-link')).toHaveAttribute('href', '/dashboard/skills');
    });
  });

  it('mutes and unmutes playback', async () => {
    const user = userEvent.setup();
    render(<Fretboard />);

    expect(screen.getByTestId('fb-audio-state')).toHaveTextContent('Audio on');

    await user.click(screen.getByTestId('fb-mute'));

    expect(screen.getByTestId('fb-audio-state')).toHaveTextContent('Muted');
  });
});
