/**
 * Component tests: saved presets on the dashboard fretboard (design v2 1b/1f).
 * The server actions are external to the browser, so they are the only fakes.
 *
 * @see components/fretboard/presets/Fretboard.Presets.tsx
 */

import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useSearchParams } from 'next/navigation';

import {
  deleteFretboardPreset,
  listFretboardPresets,
  saveFretboardPreset,
} from '@/app/actions/fretboard-presets';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { Fretboard } from '../Fretboard';

jest.mock('next/navigation', () => ({ useSearchParams: jest.fn() }));
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
jest.mock('@/app/actions/fretboard-presets', () => ({
  listFretboardPresets: jest.fn(),
  saveFretboardPreset: jest.fn(),
  deleteFretboardPreset: jest.fn(),
}));

const list = listFretboardPresets as jest.Mock;
const save = saveFretboardPreset as jest.Mock;
const del = deleteFretboardPreset as jest.Mock;

const blues = { id: 'p1', name: 'Blues in E', query: '?key=E&mode=scale&scale=blues' };

/**
 * A button of the presets row. Looked up there and not on the page: naming every one of the
 * board's 96 note buttons first takes longer than findByRole waits on a busy machine.
 */
const rowButton = (name: string) =>
  within(screen.getByTestId('fb-presets-row')).findByRole('button', { name });
const queryRowButton = (name: string) =>
  within(screen.getByTestId('fb-presets-row')).queryByRole('button', { name });

describe('Fretboard presets', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
    list.mockResolvedValue({ presets: [] });
  });

  it('says in one sentence that there are no presets', async () => {
    render(<Fretboard />);
    expect(await screen.findByTestId('fb-presets-empty')).toHaveTextContent(
      'You have no presets yet.'
    );
  });

  it('saves a named preset with a live 0 / 60 counter', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({ data: blues });
    render(<Fretboard />);

    await user.click(await screen.findByTestId('fb-save-preset'));
    expect(screen.getByTestId('fb-preset-count')).toHaveTextContent('0 / 60');
    await user.type(screen.getByTestId('fb-preset-name'), 'Blues in E');
    expect(screen.getByTestId('fb-preset-count')).toHaveTextContent('10 / 60');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(save).toHaveBeenCalledWith({ name: 'Blues in E', query: expect.stringMatching(/^\?/) });
    expect(await rowButton('Blues in E')).toBeInTheDocument();
    expect(screen.queryByTestId('fb-preset-name')).not.toBeInTheDocument();
  });

  it('shows a failed save with Retry and keeps the typed name', async () => {
    const user = userEvent.setup();
    save.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce({ data: blues });
    render(<Fretboard />);

    await user.click(await screen.findByTestId('fb-save-preset'));
    await user.type(screen.getByTestId('fb-preset-name'), 'Blues in E');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByTestId('fb-presets-error')).toHaveTextContent(
      'Could not save the preset.'
    );
    expect(screen.getByTestId('fb-preset-name')).toHaveValue('Blues in E');

    await user.click(screen.getByTestId('fb-presets-retry'));
    expect(await rowButton('Blues in E')).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['the request itself fails', () => list.mockRejectedValueOnce(new Error('offline'))],
    ['the action answers with an error', () => list.mockResolvedValueOnce({ error: 'x' })],
  ])('shows a failed list with Retry when %s', async (_, fail) => {
    const user = userEvent.setup();
    fail();
    list.mockResolvedValueOnce({ presets: [blues] });
    render(<Fretboard />);

    expect(await screen.findByTestId('fb-presets-error')).toHaveTextContent(
      'Could not load your presets.'
    );
    expect(screen.queryByTestId('fb-presets-empty')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('fb-presets-retry'));
    expect(await rowButton('Blues in E')).toBeInTheDocument();
    expect(screen.queryByTestId('fb-presets-error')).not.toBeInTheDocument();
  });

  it('asks before deleting, names the preset, and deletes on confirm', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue({ presets: [blues] });
    del.mockResolvedValue({ data: true });
    render(<Fretboard />);

    await user.click(await rowButton('Delete preset Blues in E'));
    expect(await screen.findByText('Delete preset “Blues in E”?')).toBeInTheDocument();
    expect(del).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('p1'));
    await waitFor(() => expect(queryRowButton('Blues in E')).not.toBeInTheDocument());
  });

  it('shows a failed delete with Retry and keeps the preset', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue({ presets: [blues] });
    del.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce({ data: true });
    render(<Fretboard />);

    await user.click(await rowButton('Delete preset Blues in E'));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('fb-presets-error')).toHaveTextContent(
      'Could not delete the preset.'
    );
    expect(queryRowButton('Blues in E')).toBeInTheDocument();

    await user.click(screen.getByTestId('fb-presets-retry'));
    await waitFor(() => expect(del).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(queryRowButton('Blues in E')).not.toBeInTheDocument());
  });

  it('opens a preset in place, without navigating', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue({ presets: [blues] });
    render(<Fretboard />);

    await user.click(await rowButton('Blues in E'));
    expect(screen.getByTestId('fb-title')).toHaveTextContent('E');
    expect(await rowButton('Blues in E')).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores the display switches a preset was saved with', async () => {
    const user = userEvent.setup();
    const lesson = {
      ...blues,
      id: 'p2',
      name: 'Lekcja',
      query: `${blues.query}&intervals=1&acc=flat`,
    };
    list.mockResolvedValue({ presets: [lesson] });
    render(<Fretboard />);

    await user.click(await rowButton('Lekcja'));
    expect(screen.getByTestId('fb-toggle-intervals')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('fb-accidental-flat')).toHaveAttribute('aria-pressed', 'true');
    expect(await rowButton('Lekcja')).toHaveAttribute('aria-pressed', 'true');
  });

  it('leaves nothing of the view that was on the board: shape, finish and switches', async () => {
    const user = userEvent.setup();
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams('key=A&mode=chord&chord=major&caged=G&style=studio&position=1&only=1')
    );
    list.mockResolvedValue({ presets: [blues] });
    render(<Fretboard />);

    await user.click(await rowButton('Blues in E'));
    expect(screen.getByTestId('fb-share-url').textContent).toBe(
      `/dashboard/fretboard${blues.query}`
    );
    expect(screen.getByTestId('fb-svg')).toHaveAttribute('data-style', 'engraved');
    expect(screen.queryAllByTestId(/^fb-caged-zone-/)).toHaveLength(0);
    expect(await rowButton('Blues in E')).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens a preset whose stored scale and shape no longer exist on the defaults', async () => {
    const user = userEvent.setup();
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams('key=C&mode=scale&scale=lydian&caged=E&style=mono')
    );
    const stale = { ...blues, query: '?key=H&mode=scale&scale=hirajoshi&caged=X&style=neon' };
    list.mockResolvedValue({ presets: [stale] });
    render(<Fretboard />);

    await user.click(await rowButton('Blues in E'));
    expect(screen.getByTestId('fb-share-url').textContent).toBe(
      '/dashboard/fretboard?key=A&mode=scale&scale=pentatonic_minor'
    );
    expect(screen.getAllByTestId(/^fb-cell-/)).toHaveLength(96);
  });

  it('does not show presets on the public variant', () => {
    render(<Fretboard variant="public" />);
    expect(screen.queryByTestId('fb-save-preset')).not.toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });
});
