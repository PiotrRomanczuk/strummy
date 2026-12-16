/**
 * Component tests: saved presets on the dashboard fretboard (design v2 1b/1f).
 * The server actions are external to the browser, so they are the only fakes.
 *
 * @see components/fretboard/presets/Fretboard.Presets.tsx
 */

import React from 'react';
import { screen, waitFor } from '@testing-library/react';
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

describe('Fretboard presets', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
    list.mockResolvedValue([]);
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
    expect(await screen.findByRole('button', { name: 'Blues in E' })).toBeInTheDocument();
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
    expect(await screen.findByRole('button', { name: 'Blues in E' })).toBeInTheDocument();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('shows a failed list with Retry', async () => {
    const user = userEvent.setup();
    list.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([blues]);
    render(<Fretboard />);

    expect(await screen.findByTestId('fb-presets-error')).toHaveTextContent(
      'Could not load your presets.'
    );
    expect(screen.queryByTestId('fb-presets-empty')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('fb-presets-retry'));
    expect(await screen.findByRole('button', { name: 'Blues in E' })).toBeInTheDocument();
    expect(screen.queryByTestId('fb-presets-error')).not.toBeInTheDocument();
  });

  it('asks before deleting, names the preset, and deletes on confirm', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue([blues]);
    del.mockResolvedValue({ data: true });
    render(<Fretboard />);

    await user.click(await screen.findByRole('button', { name: 'Delete preset Blues in E' }));
    expect(await screen.findByText('Delete preset “Blues in E”?')).toBeInTheDocument();
    expect(del).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('p1'));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Blues in E' })).not.toBeInTheDocument()
    );
  });

  it('shows a failed delete with Retry and keeps the preset', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue([blues]);
    del.mockResolvedValueOnce({ error: 'x' }).mockResolvedValueOnce({ data: true });
    render(<Fretboard />);

    await user.click(await screen.findByRole('button', { name: 'Delete preset Blues in E' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(await screen.findByTestId('fb-presets-error')).toHaveTextContent(
      'Could not delete the preset.'
    );
    expect(screen.getByRole('button', { name: 'Blues in E' })).toBeInTheDocument();

    await user.click(screen.getByTestId('fb-presets-retry'));
    await waitFor(() => expect(del).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Blues in E' })).not.toBeInTheDocument()
    );
  });

  it('opens a preset in place, without navigating', async () => {
    const user = userEvent.setup();
    list.mockResolvedValue([blues]);
    render(<Fretboard />);

    await user.click(await screen.findByRole('button', { name: 'Blues in E' }));
    expect(screen.getByTestId('fb-title')).toHaveTextContent('E');
    expect(screen.getByRole('button', { name: 'Blues in E' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('restores the display switches a preset was saved with', async () => {
    const user = userEvent.setup();
    const lesson = {
      ...blues,
      id: 'p2',
      name: 'Lekcja',
      query: `${blues.query}&intervals=1&acc=flat`,
    };
    list.mockResolvedValue([lesson]);
    render(<Fretboard />);

    await user.click(await screen.findByRole('button', { name: 'Lekcja' }));
    expect(screen.getByTestId('fb-toggle-intervals')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('fb-accidental-flat')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Lekcja' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not show presets on the public variant', () => {
    render(<Fretboard variant="public" />);
    expect(screen.queryByTestId('fb-save-preset')).not.toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });
});
