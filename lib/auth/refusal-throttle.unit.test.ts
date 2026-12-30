import { createRefusalThrottle, MAX_REMEMBERED, REFUSAL_WINDOW_MS } from './refusal-throttle';

describe('createRefusalThrottle', () => {
  it('lets the first line of a key through and leaves out the rest of its window', () => {
    const next = createRefusalThrottle<string>();
    expect(next('a', 'one', 0)).toEqual({
      first: { line: 'one', repeatedBefore: 0 },
      summaries: [],
    });
    expect(next('a', 'two', 1)).toEqual({ summaries: [] });
    expect(next('a', 'three', REFUSAL_WINDOW_MS - 1)).toEqual({ summaries: [] });
  });

  it('opens a new window after ten minutes and says how many were left out', () => {
    const next = createRefusalThrottle<string>();
    next('a', 'one', 0);
    next('a', 'two', 1);
    next('a', 'three', 2);
    expect(next('a', 'four', REFUSAL_WINDOW_MS)).toEqual({
      first: { line: 'four', repeatedBefore: 2 },
      summaries: [],
    });
  });

  it('counts each key on its own', () => {
    const next = createRefusalThrottle<string>();
    next('a', 'a1', 0);
    expect(next('b', 'b1', 0).first).toEqual({ line: 'b1', repeatedBefore: 0 });
  });

  it('hands over the count of a key that never came back, and only once', () => {
    const next = createRefusalThrottle<string>();
    next('gone', 'g1', 0);
    next('gone', 'g2', 1);
    next('quiet', 'q1', 2);
    expect(next('b', 'b1', REFUSAL_WINDOW_MS + 5).summaries).toEqual([{ line: 'g1', repeated: 1 }]);
    expect(next('b', 'b2', REFUSAL_WINDOW_MS + 6).summaries).toEqual([]);
  });

  it('forgets the oldest key when full, keeping its count', () => {
    const next = createRefusalThrottle<string>();
    next('k0', 'first', 0);
    next('k0', 'again', 0);
    for (let i = 1; i < MAX_REMEMBERED; i += 1) next(`k${i}`, 'x', 0);
    expect(next('extra', 'e', 1).summaries).toEqual([{ line: 'first', repeated: 1 }]);
    expect(next('k0', 'back', 2).first).toEqual({ line: 'back', repeatedBefore: 0 });
  });
});
