import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChecklistEditor } from '@/components/assignments/checklist/ChecklistEditor';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';

const items = (n: number): ChecklistItem[] =>
  Array.from({ length: n }, (_, i) => ({ id: `c${i}`, text: `Step ${i}`, done: false }));

describe('ChecklistEditor', () => {
  it('adds an empty step', () => {
    const onChange = jest.fn();
    renderWithIntl(<ChecklistEditor items={items(1)} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add checklist item' }));
    expect(onChange).toHaveBeenCalledWith([
      expect.anything(),
      expect.objectContaining({ text: '', done: false }),
    ]);
  });

  it('stops at 20 items', () => {
    const onChange = jest.fn();
    renderWithIntl(<ChecklistEditor items={items(20)} onChange={onChange} />);
    const add = screen.getByRole('button', { name: '+ Add checklist item' });
    expect(add).toBeDisabled();
    expect(screen.getByText('Max 20 items')).toBeInTheDocument();
    fireEvent.click(add);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('marks an empty step and links the error to the input', () => {
    const list = [{ id: 'c0', text: '', done: false }];
    renderWithIntl(<ChecklistEditor items={list} onChange={jest.fn()} invalidIds={['c0']} />);
    const input = screen.getByLabelText('Checklist item 1');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the step text or remove the item.');
  });
});
