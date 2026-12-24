import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ChordQuizQuestion } from './ChordQuiz.Question';

const question = { voicing: CHORD_VOICINGS[0], options: ['G', 'C', 'Am', 'E'] };

const show = (
  props: Partial<Parameters<typeof ChordQuizQuestion>[0]> = {},
  render = renderWithIntl
) => {
  const onSelect = jest.fn();
  const onNext = jest.fn();
  const view = render(
    <ChordQuizQuestion
      question={question}
      questionNumber={1}
      totalQuestions={3}
      selected={null}
      revealed={false}
      onSelect={onSelect}
      onNext={onNext}
      {...props}
    />
  );
  return { onSelect, onNext, ...view };
};

describe('ChordQuizQuestion keyboard', () => {
  it.each([
    ['1', 'G'],
    ['2', 'C'],
    ['3', 'Am'],
    ['4', 'E'],
  ])('key %s picks %s', (key, option) => {
    const { onSelect } = show();
    fireEvent.keyDown(window, { key });
    expect(onSelect.mock.calls).toEqual([[option]]);
  });

  it.each(['0', '5', '9', '-1', 'a', ' ', 'Enter', 'F1', 'Tab'])(
    'key "%s" picks nothing',
    (key) => {
      const { onSelect, onNext } = show();
      fireEvent.keyDown(window, { key });
      expect(onSelect).not.toHaveBeenCalled();
      expect(onNext).not.toHaveBeenCalled();
    }
  );

  // Ctrl+1, Cmd+1 and Alt+1 switch browser tabs; each used to record an answer.
  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
    ['Alt', { altKey: true }],
  ])('%s with a number is the browser’s shortcut, not an answer', (_name, modifier) => {
    const { onSelect } = show();
    for (const key of ['1', '2', '3', '4']) fireEvent.keyDown(window, { key, ...modifier });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('after the verdict Enter moves on and numbers do nothing', () => {
    const { onSelect, onNext } = show({ revealed: true, selected: 'C' });
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it.each(['input', 'textarea'])('leaves keys typed into an %s alone', (tag) => {
    const { onSelect } = show();
    const field = document.body.appendChild(document.createElement(tag));
    fireEvent.keyDown(field, { key: '1' });
    field.remove();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('stops listening when the question is gone', () => {
    const { onSelect, unmount } = show();
    unmount();
    fireEvent.keyDown(window, { key: '1' });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('ChordQuizQuestion verdict', () => {
  it('names the right chord after a miss, in Polish too', () => {
    show({ revealed: true, selected: 'G' }, renderPolish);
    expect(screen.getByRole('status')).toHaveTextContent('Poprawna odpowiedź: C');
  });

  it.each([
    [1, 'Next question'],
    [3, 'See results'],
  ])('question %i of 3 offers "%s"', (questionNumber, label) => {
    const { onNext } = show({ revealed: true, selected: 'C', questionNumber });
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
