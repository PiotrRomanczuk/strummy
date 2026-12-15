import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { logger } from '@/lib/logger';

import { TabViewer } from './TabViewer';
import { INITIAL_STATE, type TabViewerState } from './useAlphaTab.types';

let mockState: TabViewerState = INITIAL_STATE;

jest.mock('./useAlphaTab', () => ({
  useAlphaTab: () => ({
    containerRef: { current: null },
    viewportRef: { current: null },
    state: mockState,
    actions: {
      playPause: jest.fn(),
      stop: jest.fn(),
      setSpeed: jest.fn(),
      toggleMetronome: jest.fn(),
      toggleCountIn: jest.fn(),
      toggleLoop: jest.fn(),
      selectTrack: jest.fn(),
      setScale: jest.fn(),
    },
  }),
}));

const LABELS = {
  play: 'Play',
  pause: 'Pause',
  stop: 'Stop',
  speed: 'Speed',
  metronome: 'Metronome',
  countIn: 'Count-in',
  loop: 'Loop',
  track: 'Track',
  zoom: 'Zoom',
  loading: 'Rendering…',
  playerLoading: 'Loading the sounds…',
  error: 'The tab could not be shown',
  errorHint: 'Download the file instead.',
  download: 'Download the file',
};

function show(state: Partial<TabViewerState>) {
  mockState = { ...INITIAL_STATE, ...state };
  return render(<TabViewer fileUrl="/file" assetsUrl="/assets" labels={LABELS} />);
}

describe('TabViewer states', () => {
  it('shows a skeleton and "Rendering…" while the score is drawn', () => {
    show({});
    expect(screen.getByTestId('score-skeleton')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Rendering…');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  });

  it('says the sounds are loading once drawn, with Play still off', () => {
    show({ isRendered: true });
    expect(screen.queryByTestId('score-skeleton')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the sounds…');
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  });

  it('is quiet and playable when ready', () => {
    show({ isRendered: true, isPlayerReady: true });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
  });

  it('offers the file on an error and never prints the exception text', () => {
    const spy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    show({ error: 'TypeError: boom at /secret/path' });
    expect(screen.getByRole('alert')).toHaveTextContent('The tab could not be shown');
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download the file' })).toHaveAttribute(
      'href',
      '/file'
    );
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
