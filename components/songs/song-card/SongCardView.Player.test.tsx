import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongCardPlayer } from './SongCardView.Player';

jest.mock(
  'next/dynamic',
  () => () =>
    function PlayerStub() {
      return <div data-testid="player" />;
    }
);

const EVENTS = {
  onLoadedMetadata: jest.fn(),
  onPlaying: jest.fn(),
  onPause: jest.fn(),
  onEnded: jest.fn(),
};

const onRetry = jest.fn();
const onPlayBacking = jest.fn();

const renderPlayer = (
  youtubeId: string | null,
  status: 'loading' | 'unavailable' | 'failed',
  isBackingPlaying = false
) =>
  renderWithIntl(
    <SongCardPlayer
      youtubeId={youtubeId}
      status={status}
      isPlaying={false}
      rate={1}
      events={EVENTS}
      attach={jest.fn()}
      onRetry={onRetry}
      onPlayBacking={onPlayBacking}
      isBackingPlaying={isBackingPlaying}
    />
  );

describe('SongCardPlayer', () => {
  it('embeds the recording while it loads', () => {
    renderPlayer('Y7C21yNsw2g', 'loading');
    expect(screen.getByTestId('player')).toBeInTheDocument();
  });

  it('shows the way to YouTube for a recording that cannot play here', () => {
    renderPlayer('Y7C21yNsw2g', 'unavailable');
    expect(screen.queryByTestId('player')).not.toBeInTheDocument();
    expect(screen.getByText(/does not let it play outside YouTube/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open on YouTube/ })).toHaveAttribute(
      'href',
      'https://www.youtube.com/watch?v=Y7C21yNsw2g'
    );
  });

  it('says the player did not load, with the way to YouTube', () => {
    renderPlayer('Y7C21yNsw2g', 'failed');
    expect(screen.getByText(/player did not load/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open on YouTube/ })).toBeInTheDocument();
  });

  it('says there is no recording when the analysis has no YouTube link', () => {
    renderPlayer(null, 'loading');
    expect(screen.getByText(/no link to a YouTube recording/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers "Try again" when the player did not load, and only then', () => {
    renderPlayer('Y7C21yNsw2g', 'failed');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Play with the backing' })).not.toBeInTheDocument();
  });

  it('offers the backing track when the owner forbids embedding, until it plays', () => {
    const { unmount } = renderPlayer('Y7C21yNsw2g', 'unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Play with the backing' }));
    expect(onPlayBacking).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    unmount();
    renderPlayer('Y7C21yNsw2g', 'unavailable', true);
    expect(screen.queryByRole('button', { name: 'Play with the backing' })).not.toBeInTheDocument();
  });
});
