import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { SwipeableListItem } from './SwipeableListItem';

const mockLayoutMode = jest.fn();
jest.mock('@/hooks/useIsWidescreen', () => ({ useLayoutMode: () => mockLayoutMode() }));

const action = (name: 'Edit' | 'Delete') => screen.queryByRole('button', { name });

beforeEach(() => mockLayoutMode.mockReturnValue('mobile'));

describe('SwipeableListItem', () => {
  it('runs the handler of the action that is clicked, and only that one', () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    render(
      <SwipeableListItem onEdit={onEdit} onDelete={onDelete}>
        <span>Lesson Card</span>
      </SwipeableListItem>
    );
    expect(screen.getByText('Lesson Card')).toBeInTheDocument();

    fireEvent.click(action('Edit')!);
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(action('Delete')!);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('offers Edit alone when only onEdit is given', () => {
    render(<SwipeableListItem onEdit={jest.fn()}>Item</SwipeableListItem>);
    expect(action('Edit')).toBeInTheDocument();
    expect(action('Delete')).not.toBeInTheDocument();
  });

  it('offers Delete alone when only onDelete is given', () => {
    render(<SwipeableListItem onDelete={jest.fn()}>Item</SwipeableListItem>);
    expect(action('Delete')).toBeInTheDocument();
    expect(action('Edit')).not.toBeInTheDocument();
  });

  it('renders no action buttons off a phone, only the content', () => {
    mockLayoutMode.mockReturnValue('widescreen');
    render(
      <SwipeableListItem onEdit={jest.fn()} onDelete={jest.fn()}>
        <span>Item</span>
      </SwipeableListItem>
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Item')).toBeInTheDocument();
  });

  it('renders no buttons when no actions are given', () => {
    render(
      <SwipeableListItem>
        <span>Plain Item</span>
      </SwipeableListItem>
    );
    expect(screen.getByText('Plain Item')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
