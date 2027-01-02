import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { FretboardSkeleton } from './Fretboard.Skeleton';

describe('FretboardSkeleton', () => {
  it('announces that the explorer is loading, under the given label', () => {
    render(<FretboardSkeleton label="Ładowanie gryfu" />);

    expect(screen.getByRole('status', { name: 'Ładowanie gryfu' })).toHaveAttribute(
      'aria-busy',
      'true'
    );
  });
});
