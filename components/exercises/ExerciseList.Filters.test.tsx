import { act, fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseList } from './ExerciseList';

const replace = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), replace }) }));
jest.mock('@/app/actions/song-exercises', () => ({ deleteSongExercise: jest.fn() }));

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const exercise: SongExercise = {
  id: 'e1',
  songId: SONG,
  songTitle: 'Come Together',
  songAuthor: 'The Beatles',
  partN: 3,
  name: 'Main riff',
  kind: 'riff',
  tempoPercent: 60,
  source: 'recording',
  note: null,
  createdAt: '2026-11-26T10:00:00Z',
};
const songs = [
  { id: SONG, title: 'Come Together' },
  { id: '11111111-1111-4111-8111-111111111111', title: null },
];

// Radix Select needs these jsdom gaps filled to open.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

const pick = (label: string, option: string) => {
  fireEvent.keyDown(screen.getByRole('combobox', { name: label }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('option', { name: option }));
};

describe('ExerciseList filters and pages', () => {
  it('shows the filter as a GET form with the current values', () => {
    renderWithIntl(
      <ExerciseList
        exercises={[exercise]}
        total={1}
        params={{ kind: 'riff', song: SONG, q: 'intro', page: 1 }}
        songs={songs}
      />
    );
    const form = screen.getByRole('search', { name: 'Filter exercises' });
    expect(within(form).queryByRole('button')).not.toBeInTheDocument();
    expect(within(form).getByLabelText('Name')).toHaveValue('intro');
    expect(within(form).getByRole('combobox', { name: 'Kind' })).toHaveTextContent('Riff');
    expect(within(form).getByRole('combobox', { name: 'Song' })).toHaveTextContent('Come Together');
    // The named Select keeps a native field, so the GET form still sends kind and song.
    expect(form.querySelector('select[name="kind"]')).toHaveValue('riff');
    expect(form.querySelector('select[name="song"]')).toHaveValue(SONG);
    expect(within(form).getByRole('link', { name: 'Clear filters' })).toHaveAttribute(
      'href',
      '/dashboard/exercises'
    );
    fireEvent.keyDown(within(form).getByRole('combobox', { name: 'Song' }), { key: 'Enter' });
    expect(screen.getByRole('option', { name: 'Untitled song' })).toBeInTheDocument();
  });

  it('says nothing matches, rather than how to add the first exercise, when a filter empties the list', () => {
    renderWithIntl(
      <ExerciseList exercises={[]} total={0} params={{ kind: 'strum', page: 1 }} songs={songs} />
    );
    expect(screen.getByText('No exercise matches this filter')).toBeInTheDocument();
    expect(screen.queryByText('No exercises yet')).not.toBeInTheDocument();
    expect(screen.getByRole('search')).toBeInTheDocument();
  });

  it('counts every match, not just this page, and pages with the filter kept', () => {
    renderWithIntl(
      <ExerciseList
        exercises={[exercise]}
        total={261}
        params={{ kind: 'riff', page: 2 }}
        songs={songs}
      />
    );
    expect(screen.getByText(/^261 exercises/)).toBeInTheDocument();
    const pages = screen
      .getByText('26–50 of 261')
      .closest('[data-slot="list-pagination"]') as HTMLElement;
    expect(within(pages).getByRole('link', { name: '← Previous' })).toHaveAttribute(
      'href',
      '/dashboard/exercises?kind=riff'
    );
    expect(within(pages).getByRole('link', { name: 'Next →' })).toHaveAttribute(
      'href',
      '/dashboard/exercises?kind=riff&page=3'
    );
  });

  it('has no pager when everything fits on one page', () => {
    renderWithIntl(
      <ExerciseList exercises={[exercise]} total={25} params={{ page: 1 }} songs={songs} />
    );
    expect(screen.queryByRole('link', { name: 'Next →' })).not.toBeInTheDocument();
  });

  describe('applies the filter without a button', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      replace.mockReset();
    });
    afterEach(() => jest.useRealTimers());

    const renderList = () =>
      renderWithIntl(
        <ExerciseList
          exercises={[exercise]}
          total={30}
          params={{ q: 'old', page: 3 }}
          songs={songs}
        />
      );

    it('changes the address at once for kind and song, back on the first page', () => {
      renderList();
      pick('Kind', 'Strumming');
      expect(replace).toHaveBeenLastCalledWith('/dashboard/exercises?kind=strum&q=old', {
        scroll: false,
      });
      pick('Song', 'Come Together');
      expect(replace).toHaveBeenLastCalledWith(`/dashboard/exercises?song=${SONG}&q=old`, {
        scroll: false,
      });
    });

    it('waits about 300 ms after typing, then searches once', () => {
      renderList();
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'intr' } });
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'intro' } });
      act(() => jest.advanceTimersByTime(299));
      expect(replace).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(1));
      expect(replace).toHaveBeenCalledTimes(1);
      expect(replace).toHaveBeenCalledWith('/dashboard/exercises?q=intro', { scroll: false });
    });
  });
});
