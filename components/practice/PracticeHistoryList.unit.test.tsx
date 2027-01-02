import { act, fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

import { deletePracticeSession } from '@/app/actions/practice';
import type { PracticeSessionWithSong } from '@/app/actions/practice';
import { practiceFailure } from '@/lib/services/practice-errors';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { PracticeHistoryList } from './PracticeHistoryList';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/app/actions/practice', () => ({ deletePracticeSession: jest.fn() }));

const session = (over: Partial<PracticeSessionWithSong>): PracticeSessionWithSong => ({
  id: 'technique',
  song_id: null,
  song: null,
  duration_minutes: 15,
  bpm_practiced: null,
  notes: null,
  created_at: '2026-12-05T18:30:00Z',
  canUndo: false,
  ...over,
});

const technique = session({ canUndo: true });
const wonderwall = session({
  id: 'wonderwall',
  song_id: 'song-1',
  song: { id: 'song-1', title: 'Wonderwall', author: 'Oasis' },
  duration_minutes: 90,
  bpm_practiced: 80,
  notes: 'Refren wolniej',
  canUndo: true,
});

const rows = () => screen.getAllByText(/ · \d+ (min|h)/).map((line) => line.closest('.ui-row')!);
const rowOf = (index: number) => within(rows()[index] as HTMLElement);
const dialog = () => screen.getByRole('alertdialog');
const undoIn = (index: number) =>
  fireEvent.click(rowOf(index).getByRole('button', { name: 'Usuń' }));
const confirm = () =>
  act(async () => void fireEvent.click(within(dialog()).getByRole('button', { name: 'Usuń' })));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(deletePracticeSession).mockResolvedValue({ success: true });
});

describe('PracticeHistoryList: a row', () => {
  it('links a song to its page and shows its tempo and note', () => {
    renderPolish(<PracticeHistoryList sessions={[wonderwall]} />);
    expect(screen.getByRole('link', { name: 'Wonderwall' })).toHaveAttribute(
      'href',
      '/dashboard/songs/song-1'
    );
    expect(screen.getByText('5 gru, 19:30 · 1 h 30 min · 80 BPM')).toBeInTheDocument();
    expect(screen.getByText('Refren wolniej')).toBeInTheDocument();
  });

  it('calls practice without a song "Ogólna technika", with nothing to open', () => {
    renderPolish(<PracticeHistoryList sessions={[technique]} />);
    expect(screen.getByText('Ogólna technika')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('5 gru, 19:30 · 15 min')).toBeInTheDocument();
  });

  it('does not call practice of a song that is gone "general technique"', () => {
    renderPolish(<PracticeHistoryList sessions={[session({ song_id: 's9' })]} />);
    expect(screen.getByText('Utwór niedostępny')).toBeInTheDocument();
    expect(screen.queryByText('Ogólna technika')).not.toBeInTheDocument();
  });

  it('says how to start when the log is empty', () => {
    renderPolish(<PracticeHistoryList sessions={[]} />);
    expect(screen.getByText(/Zarejestruj swoją pierwszą w formularzu/)).toBeInTheDocument();
  });
});

describe('PracticeHistoryList: who may undo', () => {
  it('offers "Usuń" only on a session of today, and says so', () => {
    renderPolish(
      <PracticeHistoryList sessions={[technique, session({ id: 'older', duration_minutes: 20 })]} />
    );
    expect(rowOf(0).getByRole('button', { name: 'Usuń' })).toBeInTheDocument();
    expect(rowOf(1).queryByRole('button', { name: 'Usuń' })).not.toBeInTheDocument();
    expect(screen.getByText('Usunąć można tylko dzisiejszą sesję.')).toBeInTheDocument();
  });

  it('gives a teacher the history without "Usuń", also for a session of today', () => {
    renderPolish(<PracticeHistoryList sessions={[technique, wonderwall]} canUndo={false} />);
    expect(rows()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Usuń' })).not.toBeInTheDocument();
    expect(screen.queryByText('Usunąć można tylko dzisiejszą sesję.')).not.toBeInTheDocument();
  });

  it('says nothing about undoing when no session of today is listed', () => {
    renderPolish(<PracticeHistoryList sessions={[session({})]} />);
    expect(screen.queryByRole('button', { name: 'Usuń' })).not.toBeInTheDocument();
    expect(screen.queryByText('Usunąć można tylko dzisiejszą sesję.')).not.toBeInTheDocument();
  });
});

describe('PracticeHistoryList: undo', () => {
  it('names the clicked session and deletes that one, then reloads the history', async () => {
    renderPolish(<PracticeHistoryList sessions={[technique, wonderwall]} />);
    undoIn(1);
    expect(dialog()).toHaveTextContent('Usunąć tę sesję?');
    expect(dialog()).toHaveTextContent('Wonderwall · 1 h 30 min · 5 gru, 19:30');
    expect(deletePracticeSession).not.toHaveBeenCalled();

    await confirm();
    expect(jest.mocked(deletePracticeSession).mock.calls).toEqual([['wonderwall']]);
    expect(toast.success).toHaveBeenCalledWith('Sesja ćwiczeń usunięta');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('names a session without a song as general technique before deleting it', () => {
    renderPolish(<PracticeHistoryList sessions={[technique]} />);
    undoIn(0);
    expect(dialog()).toHaveTextContent('Ogólna technika · 15 min');
  });

  it('says so when the delete gets no answer from the server, and keeps the list', async () => {
    jest.mocked(deletePracticeSession).mockRejectedValue(new TypeError('Failed to fetch'));
    renderPolish(<PracticeHistoryList sessions={[technique]} />);
    undoIn(0);
    await confirm();
    expect(toast.error).toHaveBeenCalledWith('Nie udało się usunąć sesji. Spróbuj ponownie.');
    expect(toast.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(1);
  });

  it('deletes nothing when the student changes their mind', () => {
    renderPolish(<PracticeHistoryList sessions={[technique]} />);
    undoIn(0);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deletePracticeSession).not.toHaveBeenCalled();
  });

  it('shows why a session stays when the server refuses, and does not claim it is gone', async () => {
    jest.mocked(deletePracticeSession).mockResolvedValue(practiceFailure('not_same_day'));
    renderPolish(<PracticeHistoryList sessions={[technique]} />);
    undoIn(0);
    await confirm();
    expect(toast.error).toHaveBeenCalledWith(
      'Sesję można cofnąć tylko w dniu, w którym została zapisana.'
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
