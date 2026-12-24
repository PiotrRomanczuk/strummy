import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

import { logPracticeSession, deletePracticeSession } from '@/app/actions/practice';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { PracticeHistoryList } from '../PracticeHistoryList';
import { PracticeLogForm } from './PracticeLogForm';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/app/actions/practice', () => ({
  logPracticeSession: jest.fn(),
  deletePracticeSession: jest.fn(),
}));

const songs = [{ songId: 's1', title: 'Wonderwall', author: 'Oasis' }];

// Radix Select (the song picker) needs these jsdom gaps filled to open.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => jest.clearAllMocks());

const pickSong = (name: string) => {
  fireEvent.keyDown(screen.getByLabelText(/Utwór/), { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name }));
};

describe('PracticeLogForm', () => {
  it('starts at 30 minutes (#3752)', () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    expect(screen.getByRole('button', { name: '30' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps typed minutes that pass through a preset, and a chip clears the field (#1581 review)', () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    const field = screen.getByRole('spinbutton');
    for (const typed of ['1', '10', '100']) fireEvent.change(field, { target: { value: typed } });
    expect(field).toHaveValue(100);
    for (const preset of ['10', '15', '20', '30', '45', '60']) {
      expect(screen.getByRole('button', { name: preset })).toHaveAttribute('aria-pressed', 'false');
    }

    fireEvent.change(field, { target: { value: '25' } });
    expect(field).toHaveValue(25);

    fireEvent.click(screen.getByRole('button', { name: '45' }));
    expect(field).toHaveValue(null);
    expect(screen.getByRole('button', { name: '45' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows the duration error under the field and does not save', () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Podaj czas trwania od 1 do 480 minut');
    expect(logPracticeSession).not.toHaveBeenCalled();
  });

  it('shows the BPM field only once a song is picked', () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    expect(screen.queryByLabelText(/Ćwiczone BPM/)).not.toBeInTheDocument();
    pickSong('Wonderwall — Oasis');
    expect(screen.getByLabelText(/Ćwiczone BPM/)).toBeInTheDocument();
  });

  it('counts the notes and saves with the chosen chip', async () => {
    jest.mocked(logPracticeSession).mockResolvedValue({ success: true, sessionId: 'x' });
    renderPolish(<PracticeLogForm songs={songs} />);
    fireEvent.change(screen.getByLabelText(/Notatki/), { target: { value: 'abc' } });
    expect(screen.getByText('3/500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '20' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(logPracticeSession).toHaveBeenCalledWith({ duration_minutes: 20, notes: 'abc' });
  });

  it('shows the failure of the action as an alert', async () => {
    jest.mocked(logPracticeSession).mockResolvedValue({
      error: 'Nie udało się zapisać sesji. Spróbuj ponownie.',
      code: 'save_failed',
    });
    renderPolish(<PracticeLogForm songs={songs} />);
    fireEvent.click(screen.getByRole('button', { name: '10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać sesji');
  });
});

describe('no answer from the server (offline, a deploy in between)', () => {
  const offline = new TypeError('Failed to fetch');

  it('a failed save keeps everything typed, and can be tried again', async () => {
    jest.mocked(logPracticeSession).mockRejectedValueOnce(offline);
    renderPolish(<PracticeLogForm songs={songs} />);
    fireEvent.click(screen.getByRole('button', { name: '45' }));
    fireEvent.change(screen.getByLabelText(/Notatki/), { target: { value: 'długa notatka' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się zapisać sesji. Spróbuj ponownie.'
    );
    expect(screen.getByLabelText(/Notatki/)).toHaveValue('długa notatka');
    expect(refresh).not.toHaveBeenCalled();

    const save = screen.getByRole('button', { name: 'Zarejestruj ćwiczenia' });
    await waitFor(() => expect(save).toBeEnabled());
    jest.mocked(logPracticeSession).mockResolvedValueOnce({ success: true, sessionId: 'x' });
    fireEvent.click(save);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(jest.mocked(logPracticeSession).mock.lastCall?.[0]).toMatchObject({
      duration_minutes: 45,
      notes: 'długa notatka',
    });
  });

  it('a failed undo says so and leaves the list', async () => {
    jest.mocked(deletePracticeSession).mockRejectedValueOnce(offline);
    const session = { id: 'a', song_id: null, song: null, bpm_practiced: null, notes: null };
    const today = { created_at: '2026-12-05T18:30:00Z', duration_minutes: 15, canUndo: true };
    renderPolish(<PracticeHistoryList sessions={[{ ...session, ...today }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Usuń' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByText('Usuń'));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Nie udało się usunąć sesji. Spróbuj ponownie.')
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('PracticeHistoryList', () => {
  const base = {
    song_id: null,
    song: null,
    bpm_practiced: null,
    notes: null,
    created_at: '2026-12-05T18:30:00Z',
  };

  it('offers "Usuń" only on a session of today and confirms by naming it', async () => {
    jest.mocked(deletePracticeSession).mockResolvedValue({ success: true });
    renderPolish(
      <PracticeHistoryList
        sessions={[
          { ...base, id: 'a', duration_minutes: 15, canUndo: true },
          { ...base, id: 'b', duration_minutes: 20, canUndo: false },
        ]}
      />
    );
    expect(screen.getAllByRole('button', { name: 'Usuń' })).toHaveLength(1);
    expect(screen.getByText('Usunąć można tylko dzisiejszą sesję.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Usuń' }));
    expect(await screen.findByText('Usunąć tę sesję?')).toBeInTheDocument();
    expect(screen.getByText(/Ogólna technika · 15 min/)).toBeInTheDocument();
  });

  it('does not call practice of a song that is gone "general technique"', () => {
    const session = { ...base, id: 'a', duration_minutes: 15, canUndo: false };
    renderPolish(<PracticeHistoryList sessions={[{ ...session, song_id: 's9' }]} />);
    expect(screen.getByText('Utwór niedostępny')).toBeInTheDocument();
    expect(screen.queryByText('Ogólna technika')).not.toBeInTheDocument();
  });

  it('says how to start when the log is empty', () => {
    renderPolish(<PracticeHistoryList sessions={[]} />);
    expect(screen.getByText(/Zarejestruj swoją pierwszą w formularzu/)).toBeInTheDocument();
  });
});
