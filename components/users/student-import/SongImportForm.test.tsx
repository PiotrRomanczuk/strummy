import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { importCsvSongs } from '@/app/actions/import-csv-songs';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { CsvSongImportResult } from '@/schemas/CsvSongImportSchema';

import { SongImportForm } from './SongImportForm';

jest.mock('@/app/actions/import-csv-songs', () => ({ importCsvSongs: jest.fn() }));

const STUDENT = '62a9c235-aed2-4912-a78b-0f079079ac92';
const row = (change: Partial<NonNullable<CsvSongImportResult['results']>[number]>) => ({
  rowIndex: 0,
  date: '',
  title: 'Blackbird',
  author: '',
  success: true,
  matchStatus: 'new' as const,
  lessonCreated: false,
  songCreated: false,
  isRepertoire: true,
  ...change,
});
const summary = {
  totalRows: 3,
  songsMatched: 1,
  songsCreated: 1,
  lessonsCreated: 2,
  lessonsExisting: 0,
  repertoireAdded: 1,
  errors: 1,
};
const answer: CsvSongImportResult = {
  success: true,
  summary,
  results: [
    row({ title: 'Wonderwall', matchStatus: 'matched' }),
    row({ rowIndex: 1, title: 'Hotel California', matchStatus: 'low_confidence' }),
    row({ rowIndex: 2, title: 'Blackbird', matchStatus: 'new' }),
    row({ rowIndex: 3, title: 'Yesterday', success: false, error: 'Invalid date: 32.01.2026' }),
  ],
};

const type = (text: string) =>
  fireEvent.change(screen.getByLabelText('Song list'), { target: { value: text } });
const renderForm = () =>
  renderWithIntl(<SongImportForm studentId={STUDENT} studentName="Anna Kowalska" />);

describe('SongImportForm', () => {
  beforeEach(() => jest.mocked(importCsvSongs).mockReset());

  it('with an empty list says what to do and disables Check and Import', () => {
    renderForm();
    expect(screen.getByText('Enter at least one song')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Import songs' })).toBeDisabled();
  });

  it('previews the list: lessons for dated rows, repertoire for the rest', () => {
    renderForm();
    type('Wonderwall, 22.01.2026\nHotel California, Eagles, 29.01.2026\nBlackbird');
    expect(screen.getByText('Preview · 3 songs')).toBeInTheDocument();
    expect(screen.getByText('2 lessons · 1 to the repertoire')).toBeInTheDocument();
    expect(screen.getByText('no date')).toBeInTheDocument();
    expect(screen.getAllByText('Lesson')).toHaveLength(2);
    expect(screen.getByText('Repertoire')).toBeInTheDocument();
  });

  it('Check asks the server to validate only, shows words for the matches and no tiles', async () => {
    jest.mocked(importCsvSongs).mockResolvedValue(answer);
    renderForm();
    type('Wonderwall, 22.01.2026\nBlackbird');
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText('In the library')).toBeInTheDocument();
    expect(importCsvSongs).toHaveBeenCalledTimes(1);
    expect(importCsvSongs).toHaveBeenCalledWith(
      expect.objectContaining({ studentId: STUDENT, validateOnly: true })
    );
    expect(screen.getByText('Similar title — check')).toBeInTheDocument();
    expect(screen.getByText('New song')).toBeInTheDocument();
    expect(screen.getByText('Invalid date “32.01.2026”.')).toBeInTheDocument();
    expect(screen.queryByText('low_confidence')).not.toBeInTheDocument();
    expect(screen.queryByText('Lessons')).not.toBeInTheDocument();
    // The answer renders before the transition clears `runningMode`, so wait for the button.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Import 2 songs' })).toBeEnabled()
    );
  });

  it('Import saves, shows the tiles and offers the profile and a fresh start', async () => {
    jest.mocked(importCsvSongs).mockResolvedValue(answer);
    renderForm();
    type('Wonderwall, 22.01.2026\nBlackbird');
    fireEvent.click(await screen.findByRole('button', { name: 'Import 2 songs' }));
    expect(await screen.findByText('✓ Import finished')).toBeInTheDocument();
    expect(importCsvSongs).toHaveBeenCalledWith(expect.objectContaining({ validateOnly: false }));
    expect(screen.getByText('Lessons')).toBeInTheDocument();
    expect(screen.getByText('Errors')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View student profile →' })).toHaveAttribute(
      'href',
      `/dashboard/users/${STUDENT}`
    );
    fireEvent.click(screen.getByRole('button', { name: 'Import more' }));
    expect(screen.getByLabelText('Song list')).toHaveValue('');
    expect(screen.queryByText('✓ Import finished')).not.toBeInTheDocument();
  });

  it('shows the server error and says nothing was saved', async () => {
    jest.mocked(importCsvSongs).mockResolvedValue({ success: false, error: 'Unauthorized' });
    renderForm();
    type('Blackbird');
    fireEvent.click(await screen.findByRole('button', { name: 'Import 1 song' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The import failed: Unauthorized. Nothing was saved.'
      )
    );
    expect(screen.getByRole('textbox')).toHaveValue('Blackbird');
    // The alert renders before the transition clears the running state: wait for the button.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Import 1 song' })).toBeEnabled()
    );
  });
});
