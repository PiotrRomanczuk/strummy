/** The fretboard's way into theory: chapters that show the current scale. */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { useSearchParams } from 'next/navigation';

import { listTheoryChaptersForScale } from '@/app/actions/theory-scale-chapters';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { Fretboard } from '../Fretboard';

jest.mock('next/navigation', () => ({ useSearchParams: jest.fn() }));
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
jest.mock('@/app/actions/fretboard-presets', () => ({
  listFretboardPresets: jest.fn().mockResolvedValue({ presets: [] }),
}));
jest.mock('@/app/actions/theory-scale-chapters', () => ({ listTheoryChaptersForScale: jest.fn() }));

const list = listTheoryChaptersForScale as jest.Mock;
const lydian = {
  courseId: 'c-1',
  lessonId: 'l-6',
  title: 'Skale modalne',
  courseTitle: 'Skale — jak działają',
};

describe('Fretboard → theory chapters', () => {
  beforeEach(() => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('key=F&scale=lydian'));
    list.mockReset();
  });

  it('links the chapters that explain the scale on the board', async () => {
    list.mockResolvedValue([lydian]);
    render(<Fretboard />);
    const link = await screen.findByTestId('fb-theory-link');
    expect(list).toHaveBeenCalledWith('lydian');
    expect(link).toHaveAttribute('href', '/dashboard/theory/c-1/l-6');
    expect(link).toHaveTextContent('Skale modalne');
  });

  it('shows nothing when no chapter covers the scale', async () => {
    list.mockResolvedValue([]);
    render(<Fretboard />);
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(screen.queryByTestId('fb-theory')).not.toBeInTheDocument();
  });

  it('asks again when the scale changes', async () => {
    list.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<Fretboard />);
    await user.selectOptions(screen.getByTestId('fb-scale-select'), 'dorian');
    await waitFor(() => expect(list).toHaveBeenLastCalledWith('dorian'));
  });

  it('does not ask on the public page', () => {
    render(<Fretboard variant="public" />);
    expect(list).not.toHaveBeenCalled();
  });
});
