import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { logPracticeSession } from '@/app/actions/practice';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { PracticeLogForm } from './PracticeLogForm';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/app/actions/practice', () => ({ logPracticeSession: jest.fn() }));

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
});
