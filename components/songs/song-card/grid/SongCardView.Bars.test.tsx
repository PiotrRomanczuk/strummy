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

const renderBars = (props: { isUnsure?: boolean; onCorrect?: ((bar: number) => void) | null }) => {
  const onSeek = jest.fn();
  renderWithIntl(
    <SongCardBars card={card} position={position} showDegrees={false} onSeek={onSeek} {...props} />
  );
  return { onSeek };
};
const bar = (n: number) => screen.getByRole('button', { name: new RegExp(`^Bar ${n}:`) });
const chordOfBar = (n: number) => within(bar(n)).getAllByText(/^[A-G]/)[0];

describe('SongCardBars', () => {
  it('marks the bar that plays now and no chord as unapproved', () => {
    renderBars({});
    expect(bar(1)).toHaveAttribute('aria-current', 'true');
    expect(bar(2)).not.toHaveAttribute('aria-current');
    for (const n of [1, 2, 3]) {
      expect(chordOfBar(n)).not.toHaveAttribute('data-unsure');
      expect(chordOfBar(n)).not.toHaveClass('decoration-dotted');
    }
  });

  it('underlines with dots the chords a student sees in a part the teacher has not approved', () => {
    renderBars({ isUnsure: true });
    for (const n of [1, 2, 3]) {
      expect(chordOfBar(n)).toHaveAttribute('data-unsure', 'true');
      expect(chordOfBar(n)).toHaveClass('underline', 'decoration-dotted');
    }
  });

  it('hands a click on a bar to the correction while the teacher corrects', () => {
    const onCorrect = jest.fn();
    const { onSeek } = renderBars({ onCorrect });
    fireEvent.click(bar(2));
    expect(onCorrect).toHaveBeenCalledWith(1);
    expect(onSeek).not.toHaveBeenCalled();
  });
});
