import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { toast } from 'sonner';

import plMessages from '@/messages/pl.json';
import { STATUS_TONE_CLASSES, getStatusEntry } from '@/lib/utils/status-dictionary';
import { updateRepertoireEntryAction } from '@/app/actions/repertoire';
import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';

import { RepertoireRow } from './RepertoireRow';

jest.mock('@/app/actions/repertoire', () => ({ updateRepertoireEntryAction: jest.fn() }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: jest.fn(), replace: jest.fn() }),
}));

const update = updateRepertoireEntryAction as jest.Mock;

const makeEntry = (over: Partial<StudentRepertoireWithSong> = {}): StudentRepertoireWithSong =>
  ({
    id: 'e1',
    current_status: 'started',
    student_notes: null,
    difficulty_rating: null,
    last_practiced_at: '2026-12-05T12:00:00Z',
    song: { id: 's1', title: 'Wonderwall', author: 'Oasis' },
    ...over,
  }) as StudentRepertoireWithSong;

const renderRow = (entry: StudentRepertoireWithSong, canEdit = true) =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <RepertoireRow entry={entry} canEdit={canEdit} template="1fr 1fr" />
    </NextIntlClientProvider>
  );

const toneClass = (status: string) =>
  STATUS_TONE_CLASSES[getStatusEntry('songProgress', status).tone].split(' ')[0];

beforeEach(() => jest.clearAllMocks());

describe('RepertoireRow stage badge', () => {
  it.each([
    ['to_learn', 'Do nauki'],
    ['started', 'Rozpoczęty'],
    ['remembered', 'Zapamiętany'],
    ['with_author', 'Gra z nagraniem'],
    ['mastered', 'Opanowany'],
  ])('maps %s to the v2 badge "%s"', (status, label) => {
    renderRow(makeEntry({ current_status: status as never }));
    const badges = screen.getAllByText(label);
    expect(badges[0].className).toContain('rounded-full');
    expect(badges[0].className).toContain(toneClass(status));
  });

  it('shows an unknown status raw, in the neutral tone', () => {
    renderRow(makeEntry({ current_status: 'weird' as never }));
    expect(screen.getAllByText('weird')[0].className).toContain(toneClass('weird'));
  });

  it('formats the last practice in Polish', () => {
    renderRow(makeEntry());
    expect(screen.getAllByText(/5 gru 2026/).length).toBeGreaterThan(0);
  });
});

describe('RepertoireRow goal and due date', () => {
  it('shows both under the title and in the phone line', () => {
    renderRow(makeEntry({ goal_text: 'Refren', due_date: '2026-10-31' }), false);
    expect(screen.getAllByText(/Cel: Refren · Termin: 31 paź 2026/)).toHaveLength(2);
  });

  it('adds nothing when neither is set', () => {
    renderRow(makeEntry());
    expect(screen.queryByText(/Cel:|Termin:/)).not.toBeInTheDocument();
  });
});

describe('RepertoireRow editor', () => {
  it('has no notes toggle for staff', () => {
    renderRow(makeEntry(), false);
    expect(screen.queryByRole('button', { name: /Notatki i trudność/ })).not.toBeInTheDocument();
  });

  it('labels the toggle "Notatka" when a note exists', () => {
    renderRow(makeEntry({ student_notes: 'Refren za wolno' }));
    expect(screen.getByRole('button', { name: /Notatki i trudność/ })).toHaveTextContent('Notatka');
  });

  it('saves notes and difficulty, then confirms', async () => {
    update.mockResolvedValue({ success: true, id: 'e1' });
    renderRow(makeEntry());
    fireEvent.click(screen.getByRole('button', { name: /Notatki i trudność/ }));
    fireEvent.change(screen.getByLabelText('Moje notatki'), { target: { value: ' Em7 → G ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ustaw poziom trudności na 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano'));
    expect(update).toHaveBeenCalledWith('e1', { student_notes: 'Em7 → G', difficulty_rating: 3 });
    expect(refresh).toHaveBeenCalled();
  });

  it('shows a Polish error at the editor and never the raw server text', async () => {
    update.mockResolvedValue({ error: 'new row violates row-level security policy' });
    renderRow(makeEntry());
    fireEvent.click(screen.getByRole('button', { name: /Notatki i trudność/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się zapisać notatki. Spróbuj ponownie.'
    );
    expect(screen.queryByText(/row-level security/)).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
