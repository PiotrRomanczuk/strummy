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

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const post = (body: unknown = {}) =>
  POST(
    new NextRequest(`http://localhost/api/song/${SONG}/videos/upload-url`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: SONG }) }
  );

describe('POST /api/song/[id]/videos/upload-url', () => {
  describeStaffRefusals('POST', () => post());

  it('a teacher gets as far as input validation (400)', async () => {
    asCaller('teacher');
    expect((await post({ filename: '' })).status).toBe(400);
  });
});
