/**
 * @jest-environment node
 */
import { GET } from './route';
import { NextRequest } from 'next/server';
import { resetCircuitBreaker, clearTokenCache } from '@/lib/spotify';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

// Mock global fetch
global.fetch = jest.fn();

// The real withApiAuth runs; only who is calling is scripted.
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

const originalEnv = process.env;

describe('Spotify Features API', () => {
  const get = (query = 'id=track1') =>
    GET(new NextRequest(`http://localhost:3000/api/spotify/features?${query}`));

  describe('role table: admin and teacher', () => {
    expectRoleTable(() => get(), { allowed: ['admin', 'teacher'] });
  });

  it('lets a teacher through', async () => {
    callAs('teacher');
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('stop here'));
    expect((await get()).status).toBe(500); // reached the handler (Spotify call failed)
  });

  it('should return 400 for an id that is not a Spotify id', async () => {
    const response = await get('id=../../me');
    expect(response.status).toBe(400);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    resetCircuitBreaker();
    clearTokenCache();
    process.env = {
      ...originalEnv,
      SPOTIFY_CLIENT_ID: 'test-client-id',
      SPOTIFY_CLIENT_SECRET: 'test-client-secret',
    };
    callAs('admin');
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should return 400 if no id is provided', async () => {
    const req = new NextRequest('http://localhost:3000/api/spotify/features');
    const response = await GET(req);
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe('Query parameter "id" is required');
  });

  it('should return audio features', async () => {
    const mockTokenResponse = {
      access_token: 'mock-token',
      token_type: 'Bearer',
      expires_in: 3600,
    };

    const mockFeaturesResponse = {
      key: 2,
      mode: 1,
      tempo: 174.3,
      time_signature: 4,
      duration_ms: 258000,
    };

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockTokenResponse,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockFeaturesResponse,
      });

    const req = new NextRequest('http://localhost:3000/api/spotify/features?id=track1');
    const response = await GET(req);

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data).toEqual({
      key: 2,
      mode: 1,
      tempo: 174.3,
      time_signature: 4,
      duration_ms: 258000,
    });
  });

  it('should handle Spotify API errors', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Spotify API Error'));

    const req = new NextRequest('http://localhost:3000/api/spotify/features?id=track1');
    const response = await GET(req);

    expect(response.status).toBe(500);
    const data = await response.json();
    expect(data.error).toBe('Internal Server Error');
  });
});
