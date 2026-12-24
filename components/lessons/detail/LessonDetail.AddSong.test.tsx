/**
 * Component tests: "+ Add song" — what is sent, and that a failed save says so
 * on the lesson page instead of replacing it with the error screen.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

const updateLessonSongsMock = jest.fn();
jest.mock('@/app/dashboard/lessons/actions', () => ({
  updateLessonSongs: (...args: unknown[]) => updateLessonSongsMock(...args),
}));
const refreshMock = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
const toastErrorMock = jest.fn();
jest.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => toastErrorMock(...args) } }));

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonAddSong } from './LessonDetail.AddSong';

/** What Next's `error.tsx` does with an error that nothing caught. */
class ErrorScreen extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>Coś poszło nie tak</p> : this.props.children;
  }
}

const library = [
  { id: 'on-lesson', title: 'Blackbird', author: 'The Beatles' },
  { id: 'new', title: 'Dust in the Wind', author: 'Kansas' },
];
const addButton = () => screen.getByRole('button', { name: 'Dodaj utwór' });
const pick = async (title: RegExp) => {
  fireEvent.click(addButton());
  fireEvent.click(await screen.findByRole('option', { name: title }));
};

beforeEach(() => {
  renderPolish(
    <ErrorScreen>
      <p>Lekcja</p>
      <LessonAddSong lessonId="lesson-1" currentIds={['on-lesson']} library={library} />
    </ErrorScreen>
  );
});
afterEach(() => {
  updateLessonSongsMock.mockReset();
  refreshMock.mockReset();
  toastErrorMock.mockReset();
});

describe('LessonAddSong', () => {
  it('offers only songs that are not on the lesson yet', async () => {
    fireEvent.click(addButton());
    expect(await screen.findByRole('option', { name: /Dust in the Wind/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Blackbird/ })).not.toBeInTheDocument();
  });

  it('adds the picked song to the ones on the lesson and refreshes the page', async () => {
    updateLessonSongsMock.mockResolvedValue(undefined);
    await pick(/Dust in the Wind/);

    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(updateLessonSongsMock).toHaveBeenCalledWith('lesson-1', ['on-lesson', 'new']);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it('keeps the page and says so when the song was not added; the button works again', async () => {
    updateLessonSongsMock.mockRejectedValue(new Error('Failed to update lesson songs'));
    await pick(/Dust in the Wind/);

    await waitFor(() =>
      expect(toastErrorMock).toHaveBeenCalledWith('Nie udało się dodać utworu. Spróbuj ponownie.')
    );
    expect(screen.getByText('Lekcja')).toBeInTheDocument();
    expect(refreshMock).not.toHaveBeenCalled();
    await waitFor(() => expect(addButton()).toBeEnabled());
  });
});
