import { act, renderHook } from '@testing-library/react';

import { useSongWizard } from './useSongWizard';

const attachForm = (hook: { formRef: { current: HTMLFormElement | null } }, html: string) => {
  const form = document.createElement('form');
  form.innerHTML = html;
  hook.formRef.current = form;
  document.body.appendChild(form);
  return form;
};

const STEP_1_REQUIRED = '<div data-wizard-step="1"><input name="title" required /></div>';
const STEP_2_OK = '<div data-wizard-step="2"><input name="youtube_url" /></div>';

describe('useSongWizard', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('blocks Next while a required field of the current step is empty', () => {
    const { result } = renderHook(() => useSongWizard(undefined));
    attachForm(result.current, STEP_1_REQUIRED + STEP_2_OK);

    act(() => result.current.nextStep(2));
    expect(result.current.step).toBe(1);
  });

  it('moves on once the current step is valid, and Back never validates', () => {
    const { result } = renderHook(() => useSongWizard(undefined));
    const form = attachForm(result.current, STEP_1_REQUIRED + STEP_2_OK);
    (form.elements.namedItem('title') as HTMLInputElement).value = 'Wonderwall';

    act(() => result.current.nextStep(2));
    expect(result.current.step).toBe(2);

    (form.elements.namedItem('title') as HTMLInputElement).value = '';
    act(() => result.current.nextStep(1));
    expect(result.current.step).toBe(1);
  });

  it('the stepper jumps freely, even past an invalid step', () => {
    const { result } = renderHook(() => useSongWizard(undefined));
    attachForm(result.current, STEP_1_REQUIRED);

    act(() => result.current.jumpTo(4));
    expect(result.current.step).toBe(4);
  });

  it('the last-step submit returns to the step holding the invalid field', () => {
    const { result } = renderHook(() => useSongWizard(undefined));
    attachForm(result.current, STEP_1_REQUIRED + STEP_2_OK);
    act(() => result.current.jumpTo(4));

    const event = { preventDefault: jest.fn() };
    act(() => result.current.onCreate(event as never));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(result.current.step).toBe(1);
  });

  it('sets the draft flag on Draft and clears it on Create (create form only)', () => {
    const setDraft = jest.fn();
    const { result } = renderHook(() => useSongWizard(undefined, setDraft));
    attachForm(result.current, STEP_2_OK);

    act(() => result.current.onDraft({ preventDefault: jest.fn() } as never));
    act(() => result.current.onCreate({ preventDefault: jest.fn() } as never));
    expect(setDraft.mock.calls).toEqual([[true], [false]]);
  });

  it('works without a draft setter (edit)', () => {
    const { result } = renderHook(() => useSongWizard(undefined));
    attachForm(result.current, STEP_2_OK);
    expect(() =>
      act(() => result.current.onCreate({ preventDefault: jest.fn() } as never))
    ).not.toThrow();
  });

  it('a rejected save jumps to the step of the first rejected field', () => {
    const { result, rerender } = renderHook(({ errors }) => useSongWizard(errors), {
      initialProps: { errors: undefined as Record<string, string> | undefined },
    });
    act(() => result.current.jumpTo(4));

    rerender({ errors: { tempo: 'invalid', youtube_url: 'url_invalid' } });
    expect(result.current.step).toBe(2);
  });

  it('a whole-form error leaves the user on the current step', () => {
    const { result, rerender } = renderHook(({ errors }) => useSongWizard(errors), {
      initialProps: { errors: undefined as Record<string, string> | undefined },
    });
    act(() => result.current.jumpTo(3));

    rerender({ errors: { _form: 'save_failed' } });
    expect(result.current.step).toBe(3);
  });
});
