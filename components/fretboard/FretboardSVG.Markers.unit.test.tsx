/** One position on the neck as a control: pressed by hand or by key, silent once hidden. */

import { createEvent, fireEvent, render, screen } from '@testing-library/react';

import { getScaleNotes } from '@/lib/music-theory';
import { IntlWrapper } from '@/lib/testing/intl-test-utils';

import { annotateBoard } from './fretboard.helpers';
import { FretboardSVG } from './FretboardSVG';

const onSelect = jest.fn();

const neck = (props: Partial<React.ComponentProps<typeof FretboardSVG>> = {}) =>
  render(
    <FretboardSVG
      board={annotateBoard('A', getScaleNotes('A', 'pentatonic_minor'))}
      mode="scale"
      showIntervals={false}
      hideNonScale={false}
      highlightRoot
      style="engraved"
      cagedZones={[]}
      focusCells={null}
      playingCell={null}
      selectedCell={null}
      onSelect={onSelect}
      {...props}
    />,
    { wrapper: IntlWrapper }
  );

const cell = (row: number, fret: number) => screen.getByTestId(`fb-cell-${row}-${fret}`);

describe('a position on the neck', () => {
  it.each(['Enter', ' '])('is picked with the key %p, which does not scroll the page', (key) => {
    neck();
    const event = createEvent.keyDown(cell(1, 1), { key });
    fireEvent(cell(1, 1), event);
    expect(onSelect).toHaveBeenCalledWith(1, 1, 'C');
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves every other key to the page', () => {
    neck();
    for (const key of ['Tab', 'a', 'ArrowRight', 'Escape']) {
      const event = createEvent.keyDown(cell(1, 1), { key });
      fireEvent(cell(1, 1), event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('hidden, it is out of the tab order and out of the accessibility tree', () => {
    neck({ hideNonScale: true });
    // F is not in A minor pentatonic, G is.
    expect(cell(0, 1)).toHaveAttribute('tabindex', '-1');
    expect(cell(0, 1)).toHaveAttribute('aria-hidden', 'true');
    expect(cell(0, 3)).toHaveAttribute('tabindex', '0');
    expect(cell(0, 3)).toHaveAttribute('aria-hidden', 'false');
  });

  it('outside the focused position it fades but still answers', () => {
    neck({ focusCells: new Set(['0-5']) });
    expect(cell(0, 5)).toHaveAttribute('data-outside-position', 'false');
    expect(cell(0, 3)).toHaveAttribute('data-outside-position', 'true');
    fireEvent.click(cell(0, 3));
    expect(onSelect).toHaveBeenCalledWith(0, 3, 'G');
  });

  it('pulses where the walk is and rings where the user tapped, one position each', () => {
    const { container } = neck({
      playingCell: { row: 5, fret: 5 },
      selectedCell: { row: 0, fret: 5 },
    });
    expect(cell(5, 5).querySelector('animate')).not.toBeNull();
    // The root (radius 13) with a ring 3.5 wider.
    expect(container.querySelectorAll('circle[r="16.5"]')).toHaveLength(1);
    expect(cell(0, 5).querySelector('circle[r="16.5"]')).not.toBeNull();
  });
});
