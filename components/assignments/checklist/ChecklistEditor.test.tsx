import { useState } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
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

  describe('exercise link', () => {
    const exercises = [
      { id: 'ex1', title: 'Spider walk', author: null, level: 'beginner' },
      { id: 'ex2', title: 'Chromatic run', author: null, level: 'beginner' },
    ];
    const linked: ChecklistItem = { id: 'c0', text: 'Warm up', done: false, song_id: 'ex1' };
    const blank: ChecklistItem = { id: 'c0', text: '  ', done: false };

    /** The editor with real state, so re-renders (and focus) happen. */
    const Stateful = (props: { initial: ChecklistItem[]; onChange: jest.Mock; list?: [] }) => {
      const [state, setState] = useState(props.initial);
      return (
        <ChecklistEditor
          items={state}
          exercises={props.list ?? exercises}
          onChange={(next) => {
            setState(next);
            props.onChange(next);
          }}
        />
      );
    };
    const setup = (initial: ChecklistItem[], list?: []) => {
      const onChange = jest.fn();
      renderWithIntl(<Stateful initial={initial} onChange={onChange} list={list} />);
      return onChange;
    };
    const choose = (trigger: string, option: RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: trigger }));
      fireEvent.click(screen.getByRole('option', { name: option }));
    };
    const remove = () =>
      fireEvent.click(screen.getByRole('button', { name: 'Remove exercise from item 1' }));

    it('links the picked exercise to that item only and keeps its text', () => {
      const list = items(2);
      const onChange = setup(list);
      choose('Add exercise to item 2', /Spider walk/);
      expect(onChange).toHaveBeenLastCalledWith([list[0], { ...list[1], song_id: 'ex1' }]);
    });

    it('fills a blank item with the title and follows a change of exercise', () => {
      const onChange = setup([blank]);
      choose('Add exercise to item 1', /Spider walk/);
      expect(onChange).toHaveBeenLastCalledWith([
        { id: 'c0', text: 'Spider walk', done: false, song_id: 'ex1' },
      ]);
      choose('Exercise: Spider walk', /Chromatic run/);
      expect(onChange).toHaveBeenLastCalledWith([
        { id: 'c0', text: 'Chromatic run', done: false, song_id: 'ex2' },
      ]);
    });

    it('keeps focus on the trigger after picking and after removing', async () => {
      const onChange = setup(items(1));
      choose('Add exercise to item 1', /Spider walk/);
      const trigger = screen.getByRole('button', { name: 'Exercise: Spider walk' });
      await waitFor(() => expect(trigger).toHaveFocus());
      remove();
      expect(screen.getByRole('button', { name: 'Add exercise to item 1' })).toHaveFocus();
      const [item] = onChange.mock.calls.at(-1)[0];
      expect('song_id' in item).toBe(false);
      expect(item.text).toBe('Step 0');
    });

    it.each([undefined, []])('offers no exercise when the list is %p', (list) => {
      renderWithIntl(<ChecklistEditor items={items(1)} onChange={jest.fn()} exercises={list} />);
      expect(screen.queryByText('+ Add exercise')).not.toBeInTheDocument();
    });

    it('shows a missing exercise as unavailable; removing it focuses the text', () => {
      const onChange = setup([linked], []);
      expect(screen.getByText('Exercise unavailable')).toBeInTheDocument();
      remove();
      expect(onChange).toHaveBeenLastCalledWith([{ id: 'c0', text: 'Warm up', done: false }]);
      expect(screen.getByLabelText('Checklist item 1')).toHaveFocus();
    });
  });

  it('marks an empty step and links the error to the input', () => {
    const list = [{ id: 'c0', text: '', done: false }];
    renderWithIntl(<ChecklistEditor items={list} onChange={jest.fn()} invalidIds={['c0']} />);
    const input = screen.getByLabelText('Checklist item 1');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the step text or remove the item.');
  });
});
