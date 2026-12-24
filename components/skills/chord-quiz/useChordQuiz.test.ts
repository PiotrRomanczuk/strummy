import { act, renderHook } from '@testing-library/react';

import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { ChordQuizSessionSchema } from '@/schemas/ChordQuizAttemptSchema';
import { useChordQuiz } from './useChordQuiz';

const NOW = Date.parse('2026-12-24T18:00:00Z');
const MINUTE = 60_000;
const POOL = CHORD_VOICINGS.slice(0, 5);

const start = (questionCount = 3) =>
  renderHook(() => useChordQuiz({ questionCount, pool: POOL })).result;
type Quiz = ReturnType<typeof start>;

/** Answers the question on screen, `after` milliseconds from now. */
const answer = (quiz: Quiz, isRight = true, after = 1000) => {
  jest.setSystemTime(Date.now() + after);
  const { voicing, options } = quiz.current.current!;
  act(() => quiz.current.selectAnswer(options.find((o) => (o === voicing.name) === isRight)!));
};
const next = (quiz: Quiz) => act(() => quiz.current.next());

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

describe('useChordQuiz: a round', () => {
  it('goes answer, reveal, next, and ends after the last question', () => {
    const quiz = start(3);
    expect(quiz.current).toMatchObject({ currentIndex: 0, phase: 'answering', attempts: [] });

    for (let i = 0; i < 3; i++) {
      expect(quiz.current).toMatchObject({ currentIndex: i, phase: 'answering', selected: null });
      answer(quiz, i !== 1);
      expect(quiz.current.phase).toBe('reveal');
      next(quiz);
    }

    expect(quiz.current).toMatchObject({ phase: 'finished', score: 2 });
    expect(quiz.current.attempts.map((a) => a.is_correct)).toEqual([true, false, true]);
    expect(quiz.current.attempts.map((a) => a.chord_id)).toEqual(
      quiz.current.questions.map((q) => q.voicing.id)
    );
  });

  it('records one answer per question, however often it is clicked', () => {
    const quiz = start();
    const { options } = quiz.current.current!;
    act(() => quiz.current.selectAnswer(options[0]));
    act(() => quiz.current.selectAnswer(options[1]));

    expect(quiz.current.attempts).toHaveLength(1);
    expect(quiz.current.selected).toBe(options[0]);
  });

  it('cannot skip or end a question that has no answer', () => {
    const quiz = start();
    next(quiz);
    act(() => quiz.current.finish());

    expect(quiz.current).toMatchObject({ currentIndex: 0, phase: 'answering', attempts: [] });
  });

  it('stays finished: neither answers nor "next" change a round that ended', () => {
    const quiz = start(1);
    answer(quiz);
    next(quiz);
    const before = quiz.current.attempts;
    act(() => quiz.current.selectAnswer(POOL[0].name));
    next(quiz);

    expect(quiz.current.phase).toBe('finished');
    expect(quiz.current.attempts).toBe(before);
  });

  it('restarts clean', () => {
    const quiz = start(2);
    answer(quiz, false);
    act(() => quiz.current.restart());

    expect(quiz.current).toMatchObject({
      currentIndex: 0,
      phase: 'answering',
      selected: null,
      attempts: [],
      score: 0,
    });
    expect(quiz.current.questions).toHaveLength(2);
  });
});

describe('useChordQuiz: response time', () => {
  const times = (quiz: Quiz) => quiz.current.attempts.map((a) => a.response_time_ms);

  it('is measured for each question from the moment it appears', () => {
    const quiz = start(2);
    answer(quiz, true, 1200);
    jest.setSystemTime(Date.now() + 5000); // reading the verdict does not count
    next(quiz);
    answer(quiz, true, 800);

    expect(times(quiz)).toEqual([1200, 800]);
  });

  it('starts from zero in a restarted round', () => {
    const quiz = start(2);
    answer(quiz, true, 1200);
    act(() => quiz.current.restart());
    answer(quiz, true, 300);

    expect(times(quiz)).toEqual([300]);
  });

  it('is zero, not negative, when the clock goes back', () => {
    const quiz = start(1);
    answer(quiz, true, -5 * MINUTE);
    expect(times(quiz)).toEqual([0]);
  });

  // A phone put away for a quarter of an hour used to lose the whole round: the
  // save refuses a response time over ten minutes.
  it.each([
    ['ten minutes', 10 * MINUTE, 10 * MINUTE],
    ['a moment over ten minutes', 10 * MINUTE + 1, undefined],
    ['a night', 9 * 60 * MINUTE, undefined],
  ])('a question left open for %s does not lose the round', (_name, pause, recorded) => {
    const quiz = start(2);
    answer(quiz, true, pause);
    next(quiz);
    answer(quiz, true, 900);

    expect(times(quiz)).toEqual([recorded, 900]);
    expect(ChordQuizSessionSchema.safeParse(quiz.current.attempts).success).toBe(true);
  });
});
