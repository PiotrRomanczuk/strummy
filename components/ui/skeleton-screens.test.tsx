import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import {
  CalendarSkeleton,
  CardGridSkeleton,
  DetailSkeleton,
  ListSkeleton,
} from '@/components/ui/skeleton-screens';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

const SCREENS = [
  ['ListSkeleton', ListSkeleton],
  ['CardGridSkeleton', CardGridSkeleton],
  ['DetailSkeleton', DetailSkeleton],
  ['CalendarSkeleton', CalendarSkeleton],
] as const;

describe.each(SCREENS)('%s', (_name, Screen) => {
  it('is a busy status region with screen-reader text', () => {
    renderWithIntl(<Screen />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(region).toHaveTextContent('Loading');
  });

  it('renders placeholder bones and no visible "Loading..." text', () => {
    const { container } = renderWithIntl(<Screen />);
    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(2);
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });
});

it('translates the screen-reader label', () => {
  renderPolish(<ListSkeleton />);
  expect(screen.getByRole('status')).toHaveTextContent('Ładowanie');
});

it('ListSkeleton honours the number of rows', () => {
  const { container } = renderWithIntl(<ListSkeleton rows={3} />);
  expect(container.querySelectorAll('.divide-y > div')).toHaveLength(3);
});
