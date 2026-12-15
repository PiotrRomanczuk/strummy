import { render, screen } from '@testing-library/react';

import { FretboardSkeleton } from './Fretboard.Skeleton';

describe('FretboardSkeleton', () => {
  it('announces loading and lays out rail + board + three cards', () => {
    const { container } = render(<FretboardSkeleton label="Ładowanie gryfu" />);
    const root = screen.getByRole('status', { name: 'Ładowanie gryfu' });
    expect(root).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('.animate-pulse').length).toBe(9);
  });
});
