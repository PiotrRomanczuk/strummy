import { repoExercises } from '@/lib/exercises';

import { BEGINNER_PATH } from './beginner-path';
import { buildRecordingPath } from './build-recording-path';

const steps = BEGINNER_PATH.stages.flatMap((stage) => stage.steps);

describe('the beginner path', () => {
  it('names no step twice, so one recording never passes two', () => {
    const keys = buildRecordingPath(BEGINNER_PATH, [], []).stages.flatMap((stage) =>
      stage.steps.map(({ key }) => key)
    );
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it('points every exercise step at one the repo holds, so none waits to be written', () => {
    const written = new Set<string | null>(repoExercises().map(({ key }) => key));
    const exercises = steps.flatMap((step) => (step.type === 'exercise' ? [step] : []));
    expect(exercises).toHaveLength(9);
    expect(exercises.filter(({ exerciseKey }) => !written.has(exerciseKey))).toEqual([]);
  });
});
