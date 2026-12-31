import { act, renderHook } from '@testing-library/react';

import { AUTOSAVE_DELAY_MS } from './useAutosaveTriggers';
import { useSavedText } from './useSavedText';

const setup = (save: (text: string) => Promise<void>) =>
  renderHook(({ page }) => useSavedText(page, save), { initialProps: { page: 'A' } });

const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

/** True when the browser would ask before closing the tab. */
const holdsTheTab = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('autosave of a text field', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('saves once, after typing stops, without the field being left', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result } = setup(save);
    act(() => result.current.setText('AB'));
    await wait(AUTOSAVE_DELAY_MS - 1);
    act(() => result.current.setText('ABC'));
    await wait(AUTOSAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await wait(1);
    await wait(AUTOSAVE_DELAY_MS * 3);
    expect(save.mock.calls).toEqual([['ABC']]);
  });

  it('does not retry a failed save by itself, and saves the next change', async () => {
    const save = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const { result } = setup(save);
    act(() => result.current.setText('B'));
    await wait(AUTOSAVE_DELAY_MS * 10);
    expect(save.mock.calls).toEqual([['B']]);
    expect(result.current.state.kind).toBe('error');
    act(() => result.current.setText('BC'));
    await wait(AUTOSAVE_DELAY_MS);
    expect(save.mock.calls).toEqual([['B'], ['BC']]);
  });

  it('keeps what was typed during a save and sends it after that save', async () => {
    const finish: (() => void)[] = [];
    const save = jest.fn(() => new Promise<void>((resolve) => finish.push(resolve)));
    const { result, rerender } = setup(save);
    act(() => result.current.setText('B'));
    await wait(AUTOSAVE_DELAY_MS);
    act(() => result.current.setText('BC'));
    rerender({ page: 'B' });
    await wait(AUTOSAVE_DELAY_MS);
    expect(result.current.text).toBe('BC');
    expect(save.mock.calls).toEqual([['B']]);
    await act(async () => finish[0]());
    expect(save.mock.calls).toEqual([['B'], ['BC']]);
  });

  it('saves a text that is still waiting when the field is removed', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result, unmount } = setup(save);
    act(() => result.current.setText('B'));
    await act(async () => unmount());
    expect(save.mock.calls).toEqual([['B']]);
  });

  it('asks before the tab is closed only while something is not saved', async () => {
    const save = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const { result } = setup(save);
    expect(holdsTheTab()).toBe(false);
    act(() => result.current.setText('B'));
    expect(holdsTheTab()).toBe(true);
    await wait(AUTOSAVE_DELAY_MS);
    expect(holdsTheTab()).toBe(true);
    await act(async () => result.current.commit());
    expect(holdsTheTab()).toBe(false);
  });
});
