import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { CollapsibleFilterBar } from './CollapsibleFilterBar';

const filters = [
  { label: 'Beginner', value: 'beginner' },
  { label: 'Intermediate', value: 'intermediate' },
  { label: 'Advanced', value: 'advanced' },
];

const pressedChips = () =>
  screen.getAllByRole('button', { pressed: true }).map((chip) => chip.textContent);

describe('CollapsibleFilterBar', () => {
  it('renders all filter chips including the All chip', () => {
    render(<CollapsibleFilterBar filters={filters} active={null} onChange={jest.fn()} />);
    expect(screen.getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      'All',
      'Beginner',
      'Intermediate',
      'Advanced',
    ]);
  });

  it('fires onChange with the filter value when a chip is clicked', () => {
    const onChange = jest.fn();
    render(<CollapsibleFilterBar filters={filters} active={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Beginner' }));
    expect(onChange).toHaveBeenCalledWith('beginner');
  });

  it('fires onChange with null when the All chip is clicked', () => {
    const onChange = jest.fn();
    render(<CollapsibleFilterBar filters={filters} active="beginner" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('marks only the active chip as pressed', () => {
    render(<CollapsibleFilterBar filters={filters} active="intermediate" onChange={jest.fn()} />);
    expect(pressedChips()).toEqual(['Intermediate']);
  });

  it('marks only the All chip as pressed when no filter is active', () => {
    render(<CollapsibleFilterBar filters={filters} active={null} onChange={jest.fn()} />);
    expect(pressedChips()).toEqual(['All']);
  });

  it('uses a custom allLabel when provided', () => {
    render(
      <CollapsibleFilterBar
        filters={filters}
        active={null}
        onChange={jest.fn()}
        allLabel="Show All"
      />
    );
    expect(screen.getByRole('button', { name: 'Show All' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All' })).not.toBeInTheDocument();
  });
});
