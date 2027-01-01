/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { asCaller, describeStaffRefusals } from '@/lib/testing/api-staff-refusals';
import { POST } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/google-drive', () => ({}));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  loadAuthedProfile: jest.fn(),
  hasRole: (roles: Record<string, boolean>, role: string) =>
    roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
}));

const post = (body: unknown = {}) =>
  POST(
    new NextRequest('http://localhost/api/drive/files', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/drive/files', () => {
  describeStaffRefusals('POST', () => post());

  it.each(['teacher', 'admin'] as const)('%s gets as far as input validation (400)', async (c) => {
    asCaller(c);
    const res = await post({ entity_type: 'nope' });
    expect(res.status).toBe(400);
    // The body names no schema path and no database text.
    expect(await res.json()).toEqual({ error: 'Invalid request data' });
  });
});
