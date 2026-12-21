import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChecklistView } from './ChecklistView';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: mockRefresh })),
}));

const mockToggle = jest.fn();
jest.mock('@/app/actions/assignment-checklist', () => ({
  toggleChecklistItemAction: (...args: unknown[]) => mockToggle(...args),
}));

const items = [
  { id: 'c1', text: 'Left hand only', done: false },
  { id: 'c2', text: 'With metronome', done: true },
];

describe('ChecklistView', () => {
  beforeEach(() => jest.clearAllMocks());

  it('ticks a step and refreshes on success', async () => {
    mockToggle.mockResolvedValue({ success: true });
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Left hand only' }));

    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).toBeChecked();
    await waitFor(() => expect(mockToggle).toHaveBeenCalledWith('a1', 'c1', true));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(screen.getByText('2 / 2 done · 100%')).toBeInTheDocument();
  });

  it('undoes the tick and says so when saving fails', async () => {
    mockToggle.mockResolvedValue({ error: 'failed' });
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Left hand only' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/tick was undone/i);
    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).not.toBeChecked();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  describe('linked exercises', () => {
    const songId = '123e4567-e89b-42d3-a456-426614174000';
    const linked = [
      { id: 'c1', text: 'Spider walk', done: false, song_id: songId },
      { id: 'c2', text: 'Plain step', done: false },
    ];
    const exercise = {
      id: songId,
      title: 'Spider exercise',
      tabNotation: 'e|--1-2-3-4--|',
      tempo: 80,
      level: 'beginner',
    };

    it('shows a trigger that opens the tab and a link to the song', async () => {
      renderWithIntl(
        <ChecklistView assignmentId="a1" items={linked} canToggle exercises={[exercise]} />
      );

      await userEvent.click(screen.getByRole('button', { name: 'Exercise: Spider exercise' }));

      expect(screen.getByText('e|--1-2-3-4--|')).toBeInTheDocument();
      expect(screen.getByText('Beginner · 80 BPM')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open exercise' })).toHaveAttribute(
        'href',
        `/dashboard/songs/${songId}`
      );
      expect(screen.getByRole('checkbox', { name: 'Spider walk' })).not.toBeChecked();
      expect(mockToggle).not.toHaveBeenCalled();
    });

    it('shows no trigger for items without an exercise', () => {
      renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle />);

      expect(screen.queryByRole('button', { name: /^Exercise:/ })).not.toBeInTheDocument();
    });

    it('shows no trigger when the songId does not resolve', () => {
      renderWithIntl(<ChecklistView assignmentId="a1" items={linked} canToggle exercises={[]} />);

      expect(screen.queryByRole('button', { name: /^Exercise:/ })).not.toBeInTheDocument();
    });
  });

  it('keeps the steps read-only without permission', () => {
    renderWithIntl(<ChecklistView assignmentId="a1" items={items} canToggle={false} />);

    expect(screen.getByRole('checkbox', { name: 'Left hand only' })).toBeDisabled();
  });
});
