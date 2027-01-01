/** Saving an assignment as a template: what the notice may offer, and when. */
import { act, renderHook } from '@testing-library/react';

import { saveAssignmentAsTemplate } from '@/app/actions/assignment-templates';

import { useSaveAsTemplate } from './useSaveAsTemplate';

jest.mock('@/app/actions/assignment-templates', () => ({ saveAssignmentAsTemplate: jest.fn() }));
const mockSave = jest.mocked(saveAssignmentAsTemplate);

/** Every state the screen was given, in order, e.g. "error, saving". */
const watch = () => {
  const seen: string[] = [];
  const { result } = renderHook(() => {
    const template = useSaveAsTemplate('a1');
    seen.push(`${template.state.kind}${template.isPending ? ', saving' : ''}`);
    return template;
  });
  return { seen, result };
};

beforeEach(() => mockSave.mockReset());

// The notice of a failed save holds the "Try again" button, and a click while
// a save is running is ignored. Both at once is a button that does nothing.
it.each([
  ['refused', () => Promise.resolve({ error: 'failed' as const }), 'error'],
  ['lost on the way', () => Promise.reject(new Error('Failed to fetch')), 'error'],
  ['done', () => Promise.resolve({ templateId: 't9' }), 'saved'],
])('a save that is %s stops saving in the same step that shows it', async (_what, answer, end) => {
  mockSave.mockImplementation(answer);
  const { seen, result } = watch();
  await act(async () => result.current.save());

  expect(seen.at(-1)).toBe(end);
  expect(seen).not.toContain(`${end}, saving`);
});

it('ignores a second save while the first one is running', async () => {
  let finish = (_answer: { templateId: string }) => {};
  mockSave.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const { result } = watch();
  act(() => result.current.save());
  act(() => result.current.save());
  expect(mockSave).toHaveBeenCalledTimes(1);

  await act(async () => finish({ templateId: 't9' }));
  expect(result.current.state).toEqual({ kind: 'saved', templateId: 't9' });
  expect(result.current.isPending).toBe(false);
});
