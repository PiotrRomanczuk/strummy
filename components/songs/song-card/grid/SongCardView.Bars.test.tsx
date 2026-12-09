import { fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { songCardFromRows } from '@/lib/services/song-card-queries';
import type { SongCard } from '@/lib/music-theory/song-card';
import { cardPosition } from '@/lib/music-theory/song-card-clock';
import { CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW } from '@/lib/music-theory/song-card.fixture';

import { SongCardBars } from './SongCardView.Bars';

const card = songCardFromRows(CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW) as SongCard;
const position = cardPosition(card, 0.7);

const renderBars = (props: { isUnsure?: boolean; onCorrect?: ((bar: number) => void) | null }) =>
  renderWithIntl(
    <SongCardBars
      card={card}
      position={position}
      showDegrees={false}
      onSeek={jest.fn()}
      {...props}
    />
  );
const bar = (n: number) => screen.getByRole('button', { name: new RegExp(`^Bar ${n}:`) });
const chordOfBar = (n: number) => within(bar(n)).getAllByText(/^[A-G]/)[0];

describe('SongCardBars', () => {
  it('draws the chords in full ink and marks the bar that plays now', () => {
    renderBars({});
    expect(chordOfBar(1)).toHaveClass('text-[var(--ink)]');
    expect(chordOfBar(1)).not.toHaveClass('decoration-dotted');
    expect(bar(1)).toHaveAttribute('aria-current', 'true');
  });

  it('greys the chords of a part the teacher has not approved for a student', () => {
    renderBars({ isUnsure: true });
    for (const n of [1, 2, 3]) {
      expect(chordOfBar(n)).toHaveClass('text-[var(--ink-4)]', 'decoration-dotted');
    }
  });

  it('lays the bars out in two columns on a phone and four from a tablet up', () => {
    renderBars({});
    expect(screen.getByRole('list')).toHaveClass('grid-cols-2', 'sm:grid-cols-4');
  });

  it('hands a click on a bar to the correction while the teacher corrects', () => {
    const onCorrect = jest.fn();
    renderBars({ onCorrect });
    fireEvent.click(bar(2));
    expect(onCorrect).toHaveBeenCalledWith(1);
  });
});
