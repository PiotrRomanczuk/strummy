import type { ChecklistItem } from '@/schemas/AssignmentSchema';

import { exerciseOptions, withExercise } from './checklist-exercise.helpers';

const exercises = [
  { id: 'a', title: 'Alpha', author: null, category: 'Ćwiczenia' },
  { id: 'b', title: 'Beta', author: null, category: 'Ćwiczenia' },
  { id: 'long', title: 'x'.repeat(250), author: null, category: 'Ćwiczenia' },
];
const item = (text: string, song_id?: string): ChecklistItem => ({
  id: 'c0',
  text,
  done: false,
  ...(song_id && { song_id }),
});

describe('exerciseOptions', () => {
  it('keeps only the songs of the exercise category', () => {
    const songs = [
      exercises[0],
      { id: 's', title: 'Blackbird', author: null, category: 'Rock' },
      { id: 'o', title: 'Drill', author: null, category: 'Inne' },
      { id: 'n', title: 'Untitled', author: null, category: null },
      { id: 'u', title: 'No category', author: null },
    ];
    expect(exerciseOptions(songs)).toEqual([exercises[0]]);
  });
});

describe('withExercise', () => {
  it('replaces the text filled from the previous exercise', () => {
    expect(withExercise(item('Alpha', 'a'), 'b', exercises)).toEqual(item('Beta', 'b'));
  });

  it("keeps the teacher's own text when the exercise changes", () => {
    expect(withExercise(item('Slowly', 'a'), 'b', exercises)).toEqual(item('Slowly', 'b'));
  });

  it('cuts a long title to 200 characters, and still sees it as auto-filled', () => {
    const linked = withExercise(item(''), 'long', exercises);
    expect(linked.text).toBe('x'.repeat(200));
    expect(withExercise(linked, 'a', exercises)).toEqual(item('Alpha', 'a'));
  });
});
