/** With AI switched off the status page asks only for the services and shows no AI error. */
import { renderHook, waitFor } from '@testing-library/react';

import { useDebugData } from './useDebugData';

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));

it('does not ask for AI data while AI is off', async () => {
  const fetchMock = jest.fn(async () => ({ json: async () => ({ services: {}, crons: [] }) }));
  global.fetch = fetchMock as unknown as typeof fetch;

  const { result } = renderHook(() => useDebugData());

  await waitFor(() => expect(result.current.hasLoadedOnce).toBe(true));
  expect(fetchMock.mock.calls).toEqual([['/api/health']]);
  expect(result.current.ai).toMatchObject({ data: null, hasError: false });
  expect(result.current.health.hasError).toBe(false);
});
