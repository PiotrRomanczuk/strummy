/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';
import { describeStaffRefusals } from '@/lib/testing/api-staff-refusals';
import { DELETE, PATCH } from './route';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/google-drive', () => ({}));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  loadAuthedProfile: jest.fn(),
  hasRole: (roles: Record<string, boolean>, role: string) =>
    roles[`is${role[0].toUpperCase()}${role.slice(1)}`],
}));

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const VIDEO = '8f1c2d3e-1111-4222-8333-444455556666';
const params = { params: Promise.resolve({ id: SONG, videoId: VIDEO }) };
const url = `http://localhost/api/song/${SONG}/videos/${VIDEO}`;

describe('PATCH and DELETE /api/song/[id]/videos/[videoId]', () => {
  describeStaffRefusals('PATCH', () =>
    PATCH(new NextRequest(url, { method: 'PATCH', body: '{"title":"x"}' }), params)
  );
  describeStaffRefusals('DELETE', () => DELETE(new NextRequest(url, { method: 'DELETE' }), params));
});
