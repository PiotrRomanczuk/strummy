import { keepStoredTicks, type ChecklistItem } from './AssignmentSchema';

const step = (id: string, done: boolean, text = `Step ${id}`): ChecklistItem => ({
  id,
  text,
  done,
});

describe('keepStoredTicks', () => {
  it.each([
    ['ticked since the form loaded', false, true],
    ['unticked since the form loaded', true, false],
    ['still ticked', true, true],
    ['still open', false, false],
  ])('takes the stored flag of a step %s', (_what, inForm, inDatabase) => {
    expect(keepStoredTicks([step('a', inForm)], [step('a', inDatabase)])).toEqual([
      step('a', inDatabase),
    ]);
  });

  it('keeps the edited text, order, exercise link and membership', () => {
    const song_id = '123e4567-e89b-42d3-a456-426614174000';
    const edited = [
      { ...step('c', false, 'Szybciej'), song_id },
      step('new', false),
      step('a', false),
    ];
    const stored = [step('a', true), step('removed', true), step('c', true, 'Wolno')];
    expect(keepStoredTicks(edited, stored)).toEqual([
      { ...step('c', true, 'Szybciej'), song_id },
      step('new', false),
      step('a', true),
    ]);
  });

  it('returns the edited list as it is when nothing is stored', () => {
    const edited = [step('a', true), step('b', false)];
    expect(keepStoredTicks(edited, [])).toEqual(edited);
  });

  it('is empty when the teacher removed every step', () => {
    expect(keepStoredTicks([], [step('a', true)])).toEqual([]);
  });

  it('changes neither list it was given', () => {
    const edited = [step('a', false)];
    const stored = [step('a', true)];
    keepStoredTicks(edited, stored);
    expect(edited).toEqual([step('a', false)]);
    expect(stored).toEqual([step('a', true)]);
  });
});
