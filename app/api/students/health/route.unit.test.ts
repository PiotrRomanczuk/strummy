/**
 * What the real-database suite (route.rls.test.ts) cannot stage: code that throws.
 */
import { GET } from './route';

jest.mock('next/headers', () => ({
  cookies: async () => {
    throw new Error('private text');
  },
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn() },
  createLogger: () => ({ error: jest.fn() }),
}));

it('answers 500 with a fixed text when something throws', async () => {
  const response = await GET();
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: 'Internal server error' });
});
