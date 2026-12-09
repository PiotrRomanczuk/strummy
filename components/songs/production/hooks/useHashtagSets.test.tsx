/** The Production hooks show a translated message for the endpoint's error code, never its raw text. */
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { toast } from 'sonner';

import { useCreateHashtagSet } from './useHashtagSets';

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);

const answer = (status: number, body: unknown) =>
  jest.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

describe('useCreateHashtagSet errors', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('shows the translation of the code instead of the server text', async () => {
    global.fetch = answer(409, { error: 'duplicate key value violates…', code: 'conflict' });
    const { result } = renderHook(() => useCreateHashtagSet(), { wrapper });
    await act(async () => {
      result.current.mutate({ name: 'Dup', hashtags: [], is_active: true });
    });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Songs.productionErrors.conflict')
    );
  });

  it('falls back to the status when the gate answered without a code', async () => {
    global.fetch = answer(401, { error: 'Unauthorized' });
    const { result } = renderHook(() => useCreateHashtagSet(), { wrapper });
    await act(async () => {
      result.current.mutate({ name: 'X', hashtags: [], is_active: true });
    });
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Songs.productionErrors.unauthorized')
    );
  });
});
