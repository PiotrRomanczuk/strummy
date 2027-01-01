/**
 * EmptyState (default export, `components/shared/EmptyState.tsx`) — design v2
 * option 1f: full variant (mark, serif title, one sentence, one action) and the
 * compact "no filter results" variant with "Clear filters".
 *
 * NOTE: this is the only EmptyState in `components/shared/`. Local, unrelated
 * `EmptyState` helpers live inside `LessonsList.tsx` and `SongsList.tsx`.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Music } from 'lucide-react';

import EmptyState from '@/components/shared/EmptyState';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

describe('EmptyState', () => {
  it('renders the title, description, and icon for the default variant', () => {
    const { container } = render(
      <EmptyState icon={Music} title="No songs yet" description="Add your first song" />
    );

    expect(screen.getByRole('heading', { level: 2, name: 'No songs yet' })).toBeInTheDocument();
    expect(screen.getByText('Add your first song')).toBeInTheDocument();
    expect(screen.getByTestId('icon')).toBeInTheDocument();

    expect(container.querySelector('[data-slot="card"]')).not.toBeInTheDocument();
    expect(container.firstChild as HTMLElement).toHaveClass('py-11');
  });

  it('shows the default musical mark when no icon is given', () => {
    render(<EmptyState title="No songs yet" />);
    expect(screen.getByText('♪')).toBeInTheDocument();
  });

  it('renders without a description when none is provided', () => {
    render(<EmptyState title="No songs yet" />);

    expect(screen.getByText('No songs yet')).toBeInTheDocument();
    expect(screen.queryByText('Add your first song')).not.toBeInTheDocument();
  });

  it('wraps content in a Card for the card variant', () => {
    const { container } = render(
      <EmptyState variant="card" title="No lessons scheduled" description="Schedule one" />
    );

    expect(container.querySelector('[data-slot="card"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="card-content"]')).toHaveClass('py-11');
    expect(screen.getByText('No lessons scheduled')).toBeInTheDocument();
  });

  it('renders a compact padded div (no Card) for the table-cell variant', () => {
    const { container } = render(
      <EmptyState variant="table-cell" icon={Music} title="No students found" />
    );

    expect(container.querySelector('[data-slot="card"]')).not.toBeInTheDocument();
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper).toHaveClass('py-7');
    expect(wrapper).not.toHaveClass('py-11');
  });

  it('renders an action link when action.href is provided', () => {
    render(<EmptyState title="No songs yet" action={{ label: 'Add Song', href: '/songs/new' }} />);

    const link = screen.getByRole('link', { name: 'Add Song' });
    expect(link).toHaveAttribute('href', '/songs/new');
  });

  it('renders an action button that calls onClick when action.onClick is provided', () => {
    const onClick = jest.fn();
    render(<EmptyState title="No lessons scheduled" action={{ label: 'Schedule', onClick }} />);

    screen.getByRole('button', { name: 'Schedule' }).click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders no action element when action is not provided', () => {
    render(<EmptyState title="No students found" />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders the illustration instead of the icon when both are provided', () => {
    const { container } = render(
      <EmptyState title="No songs yet" icon={Music} illustration="/images/empty-songs.svg" />
    );
    expect(screen.queryByTestId('icon')).not.toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', '/images/empty-songs.svg');
  });
});

describe('EmptyState filtered variant', () => {
  it('shows a small heading, no mark, and a working "Clear filters" button', () => {
    const onClearFilters = jest.fn();
    render(
      <EmptyState
        variant="filtered"
        title="No results"
        description="Check the spelling."
        onClearFilters={onClearFilters}
      />
    );

    expect(screen.getByRole('heading', { level: 3, name: 'No results' })).toBeInTheDocument();
    expect(screen.queryByText('♪')).not.toBeInTheDocument();

    screen.getByRole('button', { name: 'Clear filters' }).click();
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('renders no button without onClearFilters and ignores action', () => {
    render(
      <EmptyState
        variant="filtered"
        title="No results"
        action={{ label: 'Add', onClick: jest.fn() }}
      />
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
