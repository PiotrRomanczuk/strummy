/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { asCaller, describeStaffRefusals } from '@/lib/testing/api-staff-refusals';
import { DELETE, GET, PATCH } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  loadAuthedProfile: jest.fn(),
  hasRole: (roles: Record<string, boolean>, role: string) =>
    roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
}));

const url = 'http://localhost/api/admin/drive-videos';
const send = (method: 'PATCH' | 'DELETE', body: unknown = {}) =>
  new NextRequest(url, { method, body: JSON.stringify(body) });

describe('/api/admin/drive-videos', () => {
  describeStaffRefusals('GET', () => GET(new NextRequest(url)), { demoBlocked: false });
  describeStaffRefusals('PATCH', () => PATCH(send('PATCH')));
  describeStaffRefusals('DELETE', () => DELETE(send('DELETE')));

  it('a teacher gets as far as input validation (400)', async () => {
    asCaller('teacher');
    expect((await PATCH(send('PATCH'))).status).toBe(400);
    expect((await DELETE(send('DELETE'))).status).toBe(400);
  });
});
