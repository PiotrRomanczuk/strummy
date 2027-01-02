import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { Skeleton } from '@/components/ui/skeleton';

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

it('Skeleton passes props through and lets the caller override the shape of the bone', () => {
  render(<Skeleton className="h-12 w-12 rounded-full" data-testid="bone" />);
  const bone = screen.getByTestId('bone');
  expect(bone).toHaveClass('animate-pulse', 'bg-muted', 'h-12', 'w-12', 'rounded-full');
  // The caller's radius replaces the default one: both on the element would leave it to CSS order.
  expect(bone).not.toHaveClass('rounded-md');
});
