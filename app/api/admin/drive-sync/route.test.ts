/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { syncDriveVideosToSongs } from '@/lib/services/drive-video-sync';
import { asCaller, describeStaffRefusals } from '@/lib/testing/api-staff-refusals';
import { GET, POST } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/drive-video-sync', () => ({ syncDriveVideosToSongs: jest.fn() }));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  loadAuthedProfile: jest.fn(),
  hasRole: (roles: Record<string, boolean>, role: string) =>
    roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
}));

const url = 'http://localhost/api/admin/drive-sync';

describe('/api/admin/drive-sync', () => {
  // A preview only reads: a demo account may call it, as before.
  describeStaffRefusals('GET', () => GET(new NextRequest(url)), { demoBlocked: false });
  describeStaffRefusals('POST', () => POST(new NextRequest(url, { method: 'POST', body: '{}' })));

  it('refuses a teacher and does not read the Drive folder', async () => {
    asCaller('teacher');
    expect((await GET(new NextRequest(url))).status).toBe(403);
    expect((await POST(new NextRequest(url, { method: 'POST', body: '{}' }))).status).toBe(403);
    expect(syncDriveVideosToSongs).not.toHaveBeenCalled();
  });
});
