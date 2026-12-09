import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { CardPart } from '@/lib/music-theory/song-card';

import { SongCardReview } from './SongCardView.Review';

const part = { n: 2, group: 'g1' } as unknown as CardPart;

const renderReview = (state: { isApproved: boolean; isEditing: boolean; names?: string[] }) => {
  const handlers = { onApprove: jest.fn(), onEdit: jest.fn() };
  renderWithIntl(
    <SongCardReview
      part={part}
      groupNames={state.names ?? ['Verse 1']}
      isApproved={state.isApproved}
      isEditing={state.isEditing}
      {...handlers}
    />
  );
  return handlers;
};

describe('SongCardReview', () => {
  it('offers the analysis as a proposal to approve or correct', () => {
    const { onApprove, onEdit } = renderReview({ isApproved: false, isEditing: false });
    expect(screen.getByText('Analysis proposal')).toBeInTheDocument();
    expect(screen.getByText('You approve this part.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve chords' }));
    expect(onApprove).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
    expect(onEdit).toHaveBeenCalledWith(true);
  });

  it('names every part an approval covers', () => {
    renderReview({ isApproved: false, isEditing: false, names: ['Verse 1', 'Verse 2'] });
    expect(
      screen.getByText(/2 parts with the same progression: Verse 1, Verse 2/)
    ).toBeInTheDocument();
  });

  it('shows the approved state with "Correct" kept and the approval withdrawable', () => {
    const { onApprove, onEdit } = renderReview({ isApproved: true, isEditing: false });
    expect(screen.getByText(/Chords approved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve chords' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
    expect(onEdit).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw approval' }));
    expect(onApprove).toHaveBeenCalledWith(false);
  });

  it('asks for a click on a bar while correcting, and ends with "Done"', () => {
    const { onEdit } = renderReview({ isApproved: false, isEditing: true });
    expect(screen.getByText(/Click a bar to change its chord/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onEdit).toHaveBeenCalledWith(false);
  });
});
