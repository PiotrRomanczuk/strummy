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

const FILE = '8f1c2d3e-1111-4222-8333-444455556666';
const params = { params: Promise.resolve({ fileId: FILE }) };
const url = `http://localhost/api/drive/files/${FILE}`;

describe('PATCH and DELETE /api/drive/files/[fileId]', () => {
  describeStaffRefusals('PATCH', () =>
    PATCH(new NextRequest(url, { method: 'PATCH', body: '{"title":"x"}' }), params)
  );
  describeStaffRefusals('DELETE', () => DELETE(new NextRequest(url, { method: 'DELETE' }), params));
});
