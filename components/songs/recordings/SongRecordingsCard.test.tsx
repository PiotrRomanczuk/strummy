import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { addSongRecording, deleteSongRecording } from '@/app/actions/song-recordings';
import { listRecordingsOfSong } from '@/lib/services/song-recordings';
import { renderServerTree, renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { SongRecording } from '@/schemas/SongRecordingSchema';

import { SongRecordingsCard } from './SongRecordingsCard';
import { SongRecordingAddButton } from './SongRecordingsCard.AddButton';

jest.mock('@/lib/services/song-recordings', () => ({ listRecordingsOfSong: jest.fn() }));
jest.mock('@/app/actions/song-recordings', () => ({
  addSongRecording: jest.fn(),
  deleteSongRecording: jest.fn(),
}));

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const ME = 'teacher-me';
const recording = (
  id: string,
  kind: SongRecording['kind'],
  url: string,
  createdBy = ME
): SongRecording => ({ id, kind, url, createdBy });

const FULL = recording('r1', 'full', 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
const HARD_1 = recording('r2', 'fragment', 'https://www.youtube.com/watch?v=bbbbbbbbbbb', 'other');
const HARD_2 = recording('r3', 'fragment', 'https://www.youtube.com/watch?v=ccccccccccc');
const SHORT = recording('r4', 'short', 'https://vm.tiktok.com/ZMabc123');

const show = (recordings: SongRecording[] | null, viewer: 'teacher' | 'admin' | 'student') => {
  jest.mocked(listRecordingsOfSong).mockResolvedValue(recordings);
  return renderServerTree(
    <SongRecordingsCard
      songId={SONG}
      canEdit={viewer !== 'student'}
      isAdmin={viewer === 'admin'}
      viewerProfileId={ME}
    />
  );
};

describe('SongRecordingsCard', () => {
  it('plays the first recording and switches to the chosen one', async () => {
    await show([FULL, HARD_1, HARD_2], 'student');
    expect(screen.getByTitle('Recording: Whole song')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/aaaaaaaaaaa'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Watch: Hard part 2' }));
    expect(screen.getByTitle('Recording: Hard part 2')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/ccccccccccc'
    );
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
  });

  it('opens a TikTok recording on its site, without a player', async () => {
    await show([SHORT], 'student');
    expect(document.querySelector('iframe')).toBeNull();
    const link = screen.getByRole('link', { name: 'Open on TikTok: Short' });
    expect(link).toHaveAttribute('href', SHORT.url);
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('gives a student nothing to change', async () => {
    await show([FULL], 'student');
    expect(screen.queryByRole('button', { name: /Add|Delete/ })).not.toBeInTheDocument();
  });

  it('shows a student no empty card; staff see where to add the first one', async () => {
    const { container, unmount } = await show([], 'student');
    expect(container).toBeEmptyDOMElement();
    unmount();
    await show([], 'teacher');
    expect(screen.getByText(/No recordings yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Add' })).toBeInTheDocument();
  });

  it('says that the list did not load instead of calling it empty', async () => {
    await show(null, 'teacher');
    expect(screen.getByText(/Could not load the recordings/)).toBeInTheDocument();
    expect(screen.queryByText(/No recordings yet/)).not.toBeInTheDocument();
  });

  it('offers a teacher to delete their own links, an admin every link', async () => {
    const { unmount } = await show([HARD_1, HARD_2], 'teacher');
    expect(screen.getAllByRole('button', { name: /^Delete recording/ })).toHaveLength(1);
    unmount();
    await show([HARD_1, HARD_2], 'admin');
    expect(screen.getAllByRole('button', { name: /^Delete recording/ })).toHaveLength(2);
  });

  it('deletes after a confirmation and keeps the row when that fails', async () => {
    jest.mocked(deleteSongRecording).mockResolvedValue({ error: 'failed' });
    await show([FULL], 'teacher');
    fireEvent.click(screen.getByRole('button', { name: 'Delete recording: Whole song' }));
    expect(deleteSongRecording).not.toHaveBeenCalled();
    // The focus follows into the question, and back out of it.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Delete recording: Whole song' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete recording: Whole song' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete.');
    expect(deleteSongRecording).toHaveBeenCalledWith('r1');
    expect(screen.getByTitle('Recording: Whole song')).toBeInTheDocument();
  });
});

describe('adding a recording', () => {
  const open = async () => {
    await show([], 'teacher');
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    fireEvent.change(screen.getByLabelText('Link to YouTube or TikTok'), {
      target: { value: 'https://youtu.be/aaaaaaaaaaa' },
    });
  };
  const save = () => fireEvent.click(screen.getByRole('button', { name: 'Add' }));

  it('sends the link with its kind and closes', async () => {
    jest.mocked(addSongRecording).mockResolvedValue({ recordingId: 'new' });
    await open();
    // The named Select keeps a native field for the form.
    fireEvent.change(document.querySelector('select[name="kind"]') as HTMLSelectElement, {
      target: { value: 'slow' },
    });
    save();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(addSongRecording).toHaveBeenCalledWith({
      songId: SONG,
      kind: 'slow',
      url: 'https://youtu.be/aaaaaaaaaaa',
    });
  });

  it.each([
    ['invalid_link', /not a link to one video/],
    ['duplicate', /already been added to this song/],
  ] as const)('stays open and explains %s', async (error, message) => {
    jest.mocked(addSongRecording).mockResolvedValue({ error });
    await open();
    save();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('names the song on a page that lists many, on the button and in the dialog', () => {
    renderWithIntl(<SongRecordingAddButton songId={SONG} songTitle="Zombie" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a recording: Zombie' }));
    expect(screen.getByRole('dialog', { name: 'Add a recording: Zombie' })).toBeInTheDocument();
  });

  it('gives the focus to the heading of its card when it goes', () => {
    const card = (songId: string | null) => (
      <section>
        <h2 tabIndex={-1}>Next</h2>
        <SongRecordingAddButton songId={songId} songTitle="Zombie" />
      </section>
    );
    const { rerender } = renderWithIntl(card(null));
    expect(document.body).toHaveFocus(); // nothing was there to lose it

    rerender(card(SONG));
    screen.getByRole('button').focus();
    rerender(card(null));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Next' })).toHaveFocus();
  });

  it('gets the focus back when its window closes, not the heading of its card', async () => {
    renderWithIntl(
      <section>
        <h2 tabIndex={-1}>Next</h2>
        <SongRecordingAddButton songId={SONG} songTitle="Zombie" />
      </section>
    );
    const button = screen.getByRole('button');
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('takes no focus from where someone is busy when it goes', () => {
    const card = (songId: string | null) => (
      <section>
        <h2 tabIndex={-1}>Next</h2>
        <SongRecordingAddButton songId={songId} songTitle="Zombie" />
        <a href="/dashboard">Elsewhere</a>
      </section>
    );
    const { rerender } = renderWithIntl(card(SONG));
    screen.getByRole('link').focus();
    rerender(card(null));
    expect(screen.getByRole('link')).toHaveFocus();
  });

  it('adds to the song it was opened for, also when the page moves on to another one meanwhile', async () => {
    jest.mocked(addSongRecording).mockResolvedValue({ recordingId: 'new' });
    const { rerender } = renderWithIntl(
      <SongRecordingAddButton songId={SONG} songTitle="Zombie" />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add a recording: Zombie' }));
    fireEvent.change(screen.getByLabelText('Link to YouTube or TikTok'), {
      target: { value: 'https://youtu.be/aaaaaaaaaaa' },
    });
    rerender(<SongRecordingAddButton songId="next-song" songTitle="Wonderwall" />);
    expect(screen.getByRole('dialog', { name: 'Add a recording: Zombie' })).toBeInTheDocument();
    save();

    const next = await screen.findByRole('button', { name: 'Add a recording: Wonderwall' });
    expect(addSongRecording).toHaveBeenCalledWith(expect.objectContaining({ songId: SONG }));
    fireEvent.click(next);
    expect(screen.getByRole('dialog', { name: 'Add a recording: Wonderwall' })).toBeInTheDocument();
  });
});
