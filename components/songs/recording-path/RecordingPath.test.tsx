import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { addSongRecording } from '@/app/actions/song-recordings';
import { buildRecordingPath } from '@/lib/songs/recording-path/build-recording-path';
import type {
  CatalogueSong,
  PathRecording,
  RecordingPathLevel,
} from '@/lib/songs/recording-path/recording-path.types';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';

import { RecordingPath } from './RecordingPath';

jest.mock('@/app/actions/song-recordings', () => ({ addSongRecording: jest.fn() }));

// Its own small level: the real one changes whenever the owner wants another song.
const LEVEL: RecordingPathLevel = {
  id: 'beginner',
  stages: [
    {
      title: 'First chords',
      steps: [
        { type: 'exercise', title: 'Tuning', exerciseKey: null },
        { type: 'exercise', title: 'Em arpeggio', exerciseKey: 'em' },
        { type: 'song', title: 'Zombie', author: 'The Cranberries' },
      ],
    },
    { title: 'Capo', steps: [{ type: 'song', title: 'Wonderwall', author: 'Oasis' }] },
  ],
};
const ZOMBIE = { id: 'zombie', title: 'Zombie', author: 'The Cranberries', exerciseKey: null };
const WONDERWALL = { id: 'wonderwall', title: 'Wonderwall', author: 'Oasis', exerciseKey: null };
const HALLELUJAH = { id: 'halle', title: 'Hallelujah', author: 'Leonard Cohen', exerciseKey: null };

const recording = (songId: string, change: Partial<PathRecording> = {}): PathRecording => ({
  id: `${songId}-recording`,
  songId,
  kind: 'full',
  url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
  createdAt: '2027-01-05T18:00:00Z',
  number: null,
  ...change,
});

const screenOf = (
  recordings: PathRecording[],
  catalogue: CatalogueSong[] = [ZOMBIE, WONDERWALL]
) => <RecordingPath path={buildRecordingPath(LEVEL, catalogue, recordings)} />;
const show = (...args: Parameters<typeof screenOf>) => renderServerTree(screenOf(...args));
const card = () => within(screen.getByRole('region', { name: /^Beginner/ }));
/** The row of a step: the list item that holds its title. */
const row = (title: string) => {
  const item = screen.getAllByText(title).find((node) => node.closest('ul'));
  return within(item?.closest('li') as HTMLElement);
};

describe('the card on top', () => {
  it('says what to record next, in which stage, and how far the level is', async () => {
    await show([recording('zombie')]);
    expect(card().getByText('Wonderwall')).toBeInTheDocument();
    expect(card().getByText('Stage 2: Capo')).toBeInTheDocument();
    expect(card().getByText('1 of 4 · 25%')).toBeInTheDocument();
    const bar = card().getByRole('progressbar', { name: 'Recorded steps: 1 of 4' });
    expect(bar).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('heading', { name: '2. Capo' })).toBeInTheDocument();
  });

  it('tells a screen reader when it moves on, also when nothing is left to record', async () => {
    const { rerender } = await show([]);
    // A screen reader says what changes inside a status it already knows, so it has to stay the same element.
    const status = card().getByRole('status');
    expect(status).toHaveTextContent('ZombieStage 1: First chords');
    // Not aria-live: an open window hides the page from a screen reader, except what carries that attribute.
    expect(document.querySelector('[aria-live]')).toBeNull();

    rerender(await resolveServerTree(screenOf([recording('zombie')])));
    expect(card().getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('WonderwallStage 2: Capo');

    rerender(await resolveServerTree(screenOf([recording('zombie'), recording('wonderwall')])));
    expect(card().getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Everything that can be recorded now is recorded.');
  });

  it('adds the recording to that song', async () => {
    jest.mocked(addSongRecording).mockResolvedValue({ recordingId: 'new' });
    await show([]);
    fireEvent.click(card().getByRole('button', { name: 'Add a recording: Zombie' }));
    fireEvent.change(screen.getByLabelText('Link to YouTube or TikTok'), {
      target: { value: 'https://youtu.be/aaaaaaaaaaa' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(addSongRecording).toHaveBeenCalledWith(expect.objectContaining({ songId: 'zombie' }));
  });

  it('points at nothing when only waiting steps are left', async () => {
    await show([recording('zombie'), recording('wonderwall')]);
    expect(
      card().getByText('Everything that can be recorded now is recorded.')
    ).toBeInTheDocument();
    expect(card().queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps an open window when the last song is recorded meanwhile, then gives the focus to its heading', async () => {
    jest.mocked(addSongRecording).mockResolvedValue({ recordingId: 'new' });
    const { rerender } = await show([recording('zombie')]);
    fireEvent.click(card().getByRole('button', { name: 'Add a recording: Wonderwall' }));
    fireEvent.change(screen.getByLabelText('Link to YouTube or TikTok'), {
      target: { value: 'https://youtu.be/bbbbbbbbbbb' },
    });
    rerender(await resolveServerTree(screenOf([recording('zombie'), recording('wonderwall')])));
    expect(screen.getByRole('dialog', { name: 'Add a recording: Wonderwall' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(card().getByRole('heading', { name: 'Beginner' })).toHaveFocus());
    expect(addSongRecording).toHaveBeenCalledWith({
      songId: 'wonderwall',
      kind: 'full',
      url: 'https://youtu.be/bbbbbbbbbbb',
    });
  });

  it('says that the whole level is recorded', async () => {
    const level = { ...LEVEL, stages: [LEVEL.stages[1]] };
    const path = buildRecordingPath(level, [WONDERWALL], [recording('wonderwall')]);
    await renderServerTree(<RecordingPath path={path} />);
    expect(card().getByText('The whole level is recorded.')).toBeInTheDocument();
    expect(card().getByText('1 of 1 · 100%')).toBeInTheDocument();
  });
});

describe('a step', () => {
  it('ready: takes the first recording too', async () => {
    await show([]);
    expect(
      row('Wonderwall').getByRole('button', { name: 'Add a recording: Wonderwall' })
    ).toBeInTheDocument();
  });

  it('recorded: links to the video and to the song, and takes another recording', async () => {
    await show([recording('zombie')]);
    const zombie = row('Zombie');
    expect(zombie.getByText('Recorded')).toBeInTheDocument();

    const video = zombie.getByRole('link', {
      name: 'Open on YouTube: Zombie, Whole song · Jan 5',
    });
    expect(video).toHaveAttribute('href', 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
    expect(video).toHaveAttribute('target', '_blank');
    expect(video).toHaveAttribute('rel', 'noopener noreferrer');

    expect(zombie.getByRole('link', { name: /The Cranberries/ })).toHaveAttribute(
      'href',
      '/dashboard/songs/zombie'
    );
    expect(zombie.getByRole('button', { name: 'Add a recording: Zombie' })).toBeInTheDocument();
    expect(zombie.getAllByRole('link')).toHaveLength(2);
  });

  it('with a short only: shows it and is still to record', async () => {
    await show([recording('zombie', { kind: 'short', url: 'https://vm.tiktok.com/ZMabc123' })]);
    const zombie = row('Zombie');
    expect(zombie.getByText('To record')).toBeInTheDocument();
    expect(
      zombie.getByRole('link', { name: 'Open on TikTok: Zombie, Short · Jan 5' })
    ).toBeInTheDocument();
    expect(zombie.getByRole('button', { name: 'Add a recording: Zombie' })).toBeInTheDocument();
  });

  it('tells two hard parts of one evening apart', async () => {
    await show([
      recording('zombie', { id: 'a', kind: 'fragment', number: 1 }),
      recording('zombie', { id: 'b', kind: 'fragment', number: 2 }),
    ]);
    expect(
      row('Zombie')
        .getAllByRole('link', { name: /Hard part/ })
        .map((link) => link.textContent)
    ).toEqual(['Hard part 1 · Jan 5', 'Hard part 2 · Jan 5']);
  });

  it('recorded on two copies of the song: leads to both, where each recording is removed', async () => {
    await show(
      [recording('wonderwall'), recording('wonderwall-2', { kind: 'short' })],
      [WONDERWALL, { ...WONDERWALL, id: 'wonderwall-2' }]
    );
    const wonderwall = row('Wonderwall');
    expect(wonderwall.getByRole('link', { name: /Oasis/ })).toHaveAttribute(
      'href',
      '/dashboard/songs/wonderwall'
    );
    const other = wonderwall.getByRole('link', {
      name: /^on another copy of the song.*Wonderwall$/,
    });
    expect(other).toHaveAttribute('href', '/dashboard/songs/wonderwall-2');
    // In one piece with its own recording, so a narrow screen cannot put it beside another one.
    const piece = within(other.parentElement as HTMLElement).getAllByRole('link');
    expect(piece.map((link) => link.textContent)).toEqual([
      'Short · Jan 5',
      'on another copy of the song: Wonderwall',
    ]);
  });

  it.each([
    ['Tuning', 'To be written'],
    ['Em arpeggio', 'Written, waiting to be loaded'],
    ['Wonderwall', 'Not in the songs'],
  ])('waiting (%s): says why and offers nothing to click', async (title, reason) => {
    await show([], [ZOMBIE]);
    const step = row(title);
    expect(step.getByText(reason)).toBeInTheDocument();
    expect(step.queryByRole('button')).not.toBeInTheDocument();
    expect(step.queryByRole('link')).not.toBeInTheDocument();
  });

  it('dates a recording by the clock in Warsaw, not by the server', async () => {
    await show([recording('zombie', { createdAt: '2026-12-31T23:30:00Z' })]);
    expect(row('Zombie').getByText(/Jan 1/)).toBeInTheDocument();
  });
});

describe('recordings off the path', () => {
  it('are counted and listed with their song', async () => {
    await show([recording('halle', { kind: 'short' })], [ZOMBIE, WONDERWALL, HALLELUJAH]);
    const section = within(screen.getByRole('region', { name: /Off the path/ }));
    expect(section.getByText('1 recording')).toBeInTheDocument();
    expect(section.getByRole('link', { name: /Leonard Cohen/ })).toHaveAttribute(
      'href',
      '/dashboard/songs/halle'
    );
    expect(section.getByRole('link', { name: /Hallelujah, Short/ })).toBeInTheDocument();
  });

  it('take no room when there are none', async () => {
    await show([recording('zombie')]);
    expect(screen.queryByText(/Off the path/)).not.toBeInTheDocument();
  });
});
