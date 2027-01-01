import { act, renderHook, waitFor } from '@testing-library/react';

import { updateRepertoireEntryAction } from '@/app/actions/repertoire';
import { useRepertoireSave } from './useRepertoireSave';

jest.mock('@/app/actions/repertoire', () => ({ updateRepertoireEntryAction: jest.fn() }));
jest.mock('sonner', () => ({ toast: { success: jest.fn() } }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

it('reports a lost connection as a failed save and keeps the editor open', async () => {
  jest.mocked(updateRepertoireEntryAction).mockRejectedValue(new TypeError('Failed to fetch'));
  const onSaved = jest.fn();
  const { result } = renderHook(() => useRepertoireSave('entry-1', onSaved));

  act(() => result.current.save('note', 3));

  await waitFor(() => expect(result.current.hasError).toBe(true));
  expect(onSaved).not.toHaveBeenCalled();
});
