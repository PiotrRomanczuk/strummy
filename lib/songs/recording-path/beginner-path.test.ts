import { patternExercises } from '@/lib/exercises';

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

  it('points only at exercises that exist, so a step does not wait for a misspelt key', () => {
    const written = new Set(patternExercises().map(({ key }) => key));
    const named = steps.flatMap((step) =>
      step.type === 'exercise' && step.exerciseKey ? [step.exerciseKey] : []
    );
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((key) => !written.has(key))).toEqual([]);
  });
});
