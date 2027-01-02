/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { asCaller, describeStaffRefusals } from '@/lib/testing/api-staff-refusals';
import { POST } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  loadAuthedProfile: jest.fn(),
  hasRole: (roles: Record<string, boolean>, role: string) =>
    roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
}));

const post = (body: unknown = {}) =>
  POST(
    new NextRequest('http://localhost/api/admin/drive-videos/create-from-spotify', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/admin/drive-videos/create-from-spotify', () => {
  describeStaffRefusals('POST', () => post());

  it('refuses a teacher', async () => {
    asCaller('teacher');
    expect((await post()).status).toBe(403);
  });

  it('an admin gets as far as input validation (400), without the schema in the answer', async () => {
    asCaller('admin');
    const res = await post({});
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid request' });
  });
});
