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
    new NextRequest('http://localhost/api/drive/files/upload-url', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/drive/files/upload-url', () => {
  describeStaffRefusals('POST', () => post());

  it('a teacher gets as far as input validation (400)', async () => {
    asCaller('teacher');
    const res = await post({ entity_type: 'nope' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid request data' });
  });
});
