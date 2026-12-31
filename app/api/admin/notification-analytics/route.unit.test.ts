/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';
import { GET } from './route';
import { readNotificationAnalytics } from '@/lib/services/notification-analytics';

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (_request: unknown, handler: () => Promise<Response>) => handler(),
}));
jest.mock('@/lib/logger', () => ({ createLogger: () => ({ error: jest.fn() }) }));
jest.mock('@/lib/services/notification-analytics', () => ({
  readNotificationAnalytics: jest.fn(),
}));

const get = () => GET(new NextRequest('http://localhost/api/admin/notification-analytics?days=30'));

it('answers 500 with a fixed text when the log cannot be read', async () => {
  jest.mocked(readNotificationAnalytics).mockRejectedValue(new Error('statement timeout'));

  const response = await get();

  expect(response.status).toBe(500);
  await expect(response.json()).resolves.toEqual({ error: 'Failed to fetch analytics' });
});
