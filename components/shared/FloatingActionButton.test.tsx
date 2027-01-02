import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { FloatingActionButton } from './FloatingActionButton';

// The shared icon mock draws every icon alike; this one tells the Plus apart.
jest.mock('lucide-react', () => ({ Plus: () => <span data-testid="icon-plus" /> }));

describe('FloatingActionButton', () => {
  it('is a button named by its label', () => {
    render(<FloatingActionButton onClick={jest.fn()} label="Add new song" />);
    expect(screen.getByRole('button', { name: 'Add new song' })).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = jest.fn();
    render(<FloatingActionButton onClick={onClick} label="Create" />);
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders a default Plus icon when no icon is provided', () => {
    render(<FloatingActionButton onClick={jest.fn()} label="Add" />);
    expect(screen.getByTestId('icon-plus')).toBeInTheDocument();
  });

  it('renders a custom icon instead of the Plus', () => {
    render(
      <FloatingActionButton
        onClick={jest.fn()}
        label="Edit"
        icon={<span data-testid="custom-icon">E</span>}
      />
    );
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-plus')).not.toBeInTheDocument();
  });
});
