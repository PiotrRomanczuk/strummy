import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { logPracticeSession } from '@/app/actions/practice';
import { practiceFailure } from '@/lib/services/practice-errors';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { PracticeSessionInputSchema } from '@/schemas/PracticeSessionSchema';

import { buildPracticeInput, validatePracticeForm } from './practice-form.helpers';
import { PracticeLogForm } from './PracticeLogForm';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/app/actions/practice', () => ({ logPracticeSession: jest.fn() }));

const WONDERWALL = '11111111-1111-4111-8111-111111111111';
const songs = [
  { songId: WONDERWALL, title: 'Wonderwall', author: 'Oasis' },
  { songId: '22222222-2222-4222-8222-222222222222', title: 'Żuraw', author: null },
];

// Radix Select (the song picker) needs these jsdom gaps filled to open.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(logPracticeSession).mockResolvedValue({ success: true, sessionId: 'x' });
});

const button = (name: string) => screen.getByRole('button', { name });
const minutesField = () => screen.getByLabelText('Niestandardowy czas trwania w minutach');
const bpmField = () => screen.getByLabelText(/Ćwiczone BPM/);
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const pickSong = (name: string) => {
  fireEvent.keyDown(screen.getByLabelText(/Utwór/), { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name }));
};
/** Clicks "log" and lets the save settle. */
const save = () => act(async () => void fireEvent.click(button('Zarejestruj ćwiczenia')));
const saved = () => jest.mocked(logPracticeSession).mock.calls.map(([input]) => input);

describe('PracticeLogForm: how long', () => {
  it.each(['1', '480'])('saves %s minutes', async (minutes) => {
    renderPolish(<PracticeLogForm songs={songs} />);
    type(minutesField(), minutes);
    await save();
    expect(saved()).toEqual([{ duration_minutes: Number(minutes) }]);
  });

  it.each(['0', '-5', '481', '99999', '1.5', ''])(
    'does not save "%s" minutes and says why',
    async (minutes) => {
      renderPolish(<PracticeLogForm songs={songs} />);
      type(minutesField(), '7'); // leaves the default chip, so clearing the field means "empty"
      type(minutesField(), minutes);
      await save();
      expect(screen.getByRole('alert')).toHaveTextContent('Podaj czas trwania od 1 do 480 minut');
      expect(saved()).toEqual([]);
    }
  );

  it('drops the error once the minutes are right', async () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    type(minutesField(), '0');
    await save();
    type(minutesField(), '12');
    await save();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(saved()).toEqual([{ duration_minutes: 12 }]);
  });
});

describe('PracticeLogForm: song and tempo', () => {
  it.each(['20', '300'])('saves a tempo of %s BPM with the song', async (bpm) => {
    renderPolish(<PracticeLogForm songs={songs} />);
    pickSong('Wonderwall — Oasis');
    type(bpmField(), bpm);
    await save();
    expect(saved()).toEqual([
      { duration_minutes: 30, song_id: WONDERWALL, bpm_practiced: Number(bpm) },
    ]);
  });

  it.each(['19', '301', '0', '-80', '80.5'])('does not save a tempo of %s BPM', async (bpm) => {
    renderPolish(<PracticeLogForm songs={songs} />);
    pickSong('Wonderwall — Oasis');
    type(bpmField(), bpm);
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('Podaj tempo od 20 do 300 BPM');
    expect(saved()).toEqual([]);
  });

  it('forgets the tempo of one song when another is picked', async () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    pickSong('Wonderwall — Oasis');
    type(bpmField(), '120');
    pickSong('Żuraw');
    expect(bpmField()).toHaveValue(null);
    await save();
    expect(saved()).toEqual([{ duration_minutes: 30, song_id: songs[1].songId }]);
  });

  it('a wrong tempo does not stand in the way once the song is taken off', async () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    pickSong('Wonderwall — Oasis');
    type(bpmField(), '5');
    pickSong('Ogólna technika (bez utworu)');
    await save();
    expect(saved()).toEqual([{ duration_minutes: 30 }]);
  });
});

describe('PracticeLogForm: saving', () => {
  it('starts afresh after a save, so the next session is not a copy of the last one', async () => {
    renderPolish(<PracticeLogForm songs={songs} />);
    pickSong('Wonderwall — Oasis');
    type(screen.getByLabelText(/Notatki/), 'Zażółć gęślą jaźń');
    fireEvent.click(button('45'));
    await save();

    expect(button('30')).toHaveAttribute('aria-pressed', 'true');
    expect(button('45')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText(/Notatki/)).toHaveValue('');
    expect(screen.queryByLabelText(/Ćwiczone BPM/)).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps everything typed when the save is refused, and a second try sends it again', async () => {
    jest.mocked(logPracticeSession).mockResolvedValueOnce(practiceFailure('save_failed'));
    renderPolish(<PracticeLogForm songs={songs} />);
    type(minutesField(), '25');
    type(screen.getByLabelText(/Notatki/), 'refren wolniej');
    await save();

    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się zapisać sesji');
    expect(minutesField()).toHaveValue(25);
    expect(screen.getByLabelText(/Notatki/)).toHaveValue('refren wolniej');
    expect(refresh).not.toHaveBeenCalled();

    await save();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(saved()).toEqual([
      { duration_minutes: 25, notes: 'refren wolniej' },
      { duration_minutes: 25, notes: 'refren wolniej' },
    ]);
  });

  it('two quick clicks log one session', async () => {
    let finish: () => void = () => undefined;
    jest.mocked(logPracticeSession).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve({ success: true, sessionId: 'x' });
      })
    );
    renderPolish(<PracticeLogForm songs={songs} />);
    fireEvent.click(button('Zarejestruj ćwiczenia'));
    fireEvent.click(button('Zarejestruj ćwiczenia'));
    expect(button('Zarejestruj ćwiczenia')).toBeDisabled();
    expect(saved()).toHaveLength(1);

    await act(async () => finish());
    await waitFor(() => expect(button('Zarejestruj ćwiczenia')).toBeEnabled());
    expect(saved()).toHaveLength(1);
  });
});

describe('the form checks exactly what the server checks', () => {
  const durations = ['', -1, 0, 0.5, 1, 30, 479.5, 480, 481, NaN, Infinity] as const;
  const tempos = ['', 0, 19, 20, 20.5, 80, 300, 301, NaN] as const;

  it.each(durations)('duration %p, with every tempo, with and without a song', (duration) => {
    for (const bpm of tempos) {
      for (const songId of ['', WONDERWALL]) {
        const values = { songId, duration, bpm, notes: ' ' };
        const isFormHappy = Object.keys(validatePracticeForm(values)).length === 0;
        const isServerHappy = PracticeSessionInputSchema.safeParse(
          buildPracticeInput(values)
        ).success;
        expect({ bpm, songId, isFormHappy }).toEqual({ bpm, songId, isFormHappy: isServerHappy });
      }
    }
  });
});
