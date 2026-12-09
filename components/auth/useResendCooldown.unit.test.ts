import { act, renderHook } from '@testing-library/react';
import { formatCooldown, RESEND_COOLDOWN_SECONDS, useResendCooldown } from './useResendCooldown';

describe('formatCooldown', () => {
  it.each([
    [60, '1:00'],
    [42, '0:42'],
    [5, '0:05'],
    [0, '0:00'],
  ])('%i s -> %s', (seconds, label) => {
    expect(formatCooldown(seconds)).toBe(label);
  });
});

describe('useResendCooldown', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const tick = (seconds: number) => {
    for (let i = 0; i < seconds; i++) act(() => void jest.advanceTimersByTime(1000));
  };

  it('starts locked for the full cooldown', () => {
    const { result } = renderHook(() => useResendCooldown());
    expect(result.current.remaining).toBe(RESEND_COOLDOWN_SECONDS);
    expect(result.current.isLocked).toBe(true);
  });

  it('counts down and unlocks at zero', () => {
    const { result } = renderHook(() => useResendCooldown(3));
    tick(2);
    expect(result.current.remaining).toBe(1);
    tick(1);
    expect(result.current.remaining).toBe(0);
    expect(result.current.isLocked).toBe(false);
  });

  it('locks again after restart()', () => {
    const { result } = renderHook(() => useResendCooldown(2));
    tick(2);
    act(() => result.current.restart());
    expect(result.current.isLocked).toBe(true);
    expect(result.current.remaining).toBe(2);
  });
});
