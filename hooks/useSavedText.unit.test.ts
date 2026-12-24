import { act, renderHook } from '@testing-library/react';

import { useSavedText } from './useSavedText';

/** A save the test finishes by hand, in the order it wants. */
function deferredSaves() {
  const calls: { text: string; finish: () => void; fail: () => void }[] = [];
  const save = jest.fn(
    (text: string) =>
      new Promise<void>((finish, reject) => {
        calls.push({ text, finish, fail: () => reject(new Error('not saved')) });
      })
  );
  return { save, calls };
}

const setup = (pageText: string, save: (text: string) => Promise<void>) =>
  renderHook(({ page }) => useSavedText(page, save), { initialProps: { page: pageText } });
type Hook = ReturnType<typeof setup>['result'];

/** Types a text and leaves the field. */
const leave = async (hook: Hook, text: string) => {
  act(() => hook.current.setText(text));
  await act(async () => hook.current.commit());
};

describe('useSavedText', () => {
  it('saves a changed text once and an unchanged one never', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result } = setup('A', save);
    await leave(result, 'A');
    expect(save).not.toHaveBeenCalled();
    await leave(result, 'B');
    await leave(result, 'B');
    expect(save.mock.calls).toEqual([['B']]);
    expect(result.current.state).toEqual({ kind: 'saved', at: expect.any(Date) });
  });

  it('takes a newer text from the page, and does not save it back', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result, rerender } = setup('A', save);
    rerender({ page: 'B' });
    expect(result.current.text).toBe('B');
    await act(async () => result.current.commit());
    expect(save).not.toHaveBeenCalled();
  });

  it('is not put back by a page that is one save behind, and still takes a newer text later', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result, rerender } = setup('A', save);
    await leave(result, 'B');
    await leave(result, 'C');
    rerender({ page: 'B' });
    expect(result.current.text).toBe('C');
    rerender({ page: 'C' });
    expect(result.current.text).toBe('C');
    rerender({ page: 'D' });
    expect(result.current.text).toBe('D');
    expect(save.mock.calls).toEqual([['B'], ['C']]);
  });

  it('keeps what is being typed when the page brings another text, and saves it', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result, rerender } = setup('A', save);
    act(() => result.current.setText('A, dopisek'));
    rerender({ page: 'B' });
    expect(result.current.text).toBe('A, dopisek');
    await act(async () => result.current.commit());
    expect(save.mock.calls).toEqual([['A, dopisek']]);
  });

  it('keeps a text that was not saved when the page brings another one, and tries again', async () => {
    const save = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const { result, rerender } = setup('A', save);
    await leave(result, 'B');
    expect(result.current.state).toEqual({ kind: 'error' });
    rerender({ page: 'C' });
    expect(result.current.text).toBe('B');
    await act(async () => result.current.commit());
    expect(save.mock.calls).toEqual([['B'], ['B']]);
    expect(result.current.state.kind).toBe('saved');
  });

  it('ends with the text left last, also when it is the first one put back meanwhile', async () => {
    const { save, calls } = deferredSaves();
    const { result } = setup('A', save);
    await leave(result, 'B');
    await leave(result, 'A');
    // One at a time: the second save must not overtake the first.
    expect(calls.map(({ text }) => text)).toEqual(['B']);

    await act(async () => calls[0].finish());
    expect(calls.map(({ text }) => text)).toEqual(['B', 'A']);
    expect(result.current.state.kind).toBe('saving');
    await act(async () => calls[1].finish());
    expect(result.current).toMatchObject({ text: 'A', state: { kind: 'saved' } });
  });
});
