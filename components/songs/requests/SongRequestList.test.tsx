/**
 * Component tests: the pending-requests queue. A decision must be visible on the card (it is not in the
 * pending list any more after the save), reversible, and a failed save must say why.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';
import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

import { addSongHref } from './SongRequestDecided';
import { SongRequestList } from './SongRequestList';

jest.mock('@/app/actions/song-requests', () => ({
  reviewSongRequest: jest.fn(),
  undoSongRequestReview: jest.fn(),
}));

import { reviewSongRequest, undoSongRequestReview } from '@/app/actions/song-requests';

const review = reviewSongRequest as jest.Mock;
const undo = undoSongRequestReview as jest.Mock;

const request = (overrides: Partial<SongRequestWithStudent> = {}): SongRequestWithStudent =>
  ({
    id: 'r1',
    student_id: 's1',
    title: 'Zombie',
    artist: 'The Cranberries',
    notes: 'Na urodziny siostry',
    url: 'https://www.youtube.com/watch?v=6Ejga4kJUts',
    status: 'pending',
    created_at: '2026-12-04T12:00:00.000Z',
    student: { id: 's1', full_name: 'Marta Kowalska' },
    ...overrides,
  }) as SongRequestWithStudent;

const setup = (requests = [request()]) => {
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages} timeZone="Europe/Warsaw">
      <SongRequestList requests={requests} />
    </NextIntlClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  review.mockReset().mockResolvedValue({ ok: true, code: 'approved', request: { id: 'r1' } });
  undo.mockReset().mockResolvedValue({ ok: true, code: 'undone', request: { id: 'r1' } });
});

describe('SongRequestList', () => {
  it('says nothing is waiting when the queue is empty', () => {
    setup([]);
    expect(screen.getByText('Brak oczekujących próśb.')).toBeInTheDocument();
  });

  it('keeps the last decided card on screen instead of switching to the empty state', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Odrzuć' }));

    expect(await screen.findByText('Odrzucona')).toBeInTheDocument();
    expect(screen.queryByText('Brak oczekujących próśb.')).not.toBeInTheDocument();
  });

  it('shows who asked, when, and the note in quotes', () => {
    setup();
    expect(screen.getByText(/Marta Kowalska/)).toBeInTheDocument();
    expect(screen.getByText(/4 grudnia 2026/)).toBeInTheDocument();
    expect(screen.getByText(/„Na urodziny siostry”/)).toBeInTheDocument();
  });

  it('keeps an approved card in place with its verdict and the way to add the song', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Zatwierdź' }));

    expect(await screen.findByText('Zatwierdzona')).toBeInTheDocument();
    expect(screen.getByText('Zatwierdzenie nie dodaje utworu do biblioteki.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dodaj ten utwór →' })).toHaveAttribute(
      'href',
      expect.stringContaining('/dashboard/songs/new?title=Zombie')
    );
    expect(screen.queryByRole('button', { name: 'Zatwierdź' })).not.toBeInTheDocument();
  });

  it('marks a rejected card without the add-song reminder', async () => {
    review.mockResolvedValue({ ok: true, code: 'rejected', request: { id: 'r1' } });
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Odrzuć' }));

    expect(await screen.findByText('Odrzucona')).toBeInTheDocument();
    expect(screen.queryByText(/nie dodaje utworu/)).not.toBeInTheDocument();
  });

  it('disables both buttons and says "Zapisuję…" while the decision is saved', async () => {
    let finish: (value: unknown) => void = () => {};
    review.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Zatwierdź' }));

    expect(await screen.findByRole('button', { name: 'Zapisuję…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Odrzuć' })).toBeDisabled();
    finish({ ok: true, code: 'approved', request: { id: 'r1' } });
    await screen.findByText('Zatwierdzona');
  });

  it('puts the request back as pending on "Cofnij"', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Zatwierdź' }));
    await user.click(await screen.findByRole('button', { name: 'Cofnij' }));

    await waitFor(() => expect(undo).toHaveBeenCalledWith('r1'));
    expect(await screen.findByRole('button', { name: 'Zatwierdź' })).toBeInTheDocument();
    expect(screen.queryByText('Zatwierdzona')).not.toBeInTheDocument();
  });

  it('explains a refused decision in words and leaves the buttons usable', async () => {
    review.mockResolvedValue({ ok: false, code: 'alreadyReviewed' });
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Zatwierdź' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ta prośba została już rozpatrzona');
    expect(screen.getByRole('button', { name: 'Zatwierdź' })).toBeEnabled();
  });

  it('treats a thrown call as a failed save', async () => {
    review.mockRejectedValue(new Error('network'));
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Odrzuć' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać decyzji');
  });
});

describe('addSongHref', () => {
  it('carries title, artist and link, leaving out what is missing', () => {
    expect(addSongHref(request())).toBe(
      '/dashboard/songs/new?title=Zombie&author=The+Cranberries&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D6Ejga4kJUts'
    );
    expect(addSongHref(request({ artist: null, url: null }))).toBe(
      '/dashboard/songs/new?title=Zombie'
    );
  });
});
