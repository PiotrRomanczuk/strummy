/**
 * @jest-environment node
 */
/** A refused duplicate is logged as one, with the track it was about. */
import { callAs } from '@/lib/testing/api-auth-as';
import { logShortcutImport } from './import-log';
import { importNowPlaying } from './import-now-playing';
import { POST } from './route';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('./import-log', () => ({ logShortcutImport: jest.fn() }));
jest.mock('./import-now-playing', () => ({ importNowPlaying: jest.fn() }));

describe('POST /api/spotify/send-to-strummy — duplicate', () => {
  it('writes status duplicate and answers 409', async () => {
    callAs('api-key-admin');
    jest.mocked(importNowPlaying).mockResolvedValue({
      status: 409,
      body: { error: 'Blackbird by The Beatles already exists in Strummy' },
      track: { id: 'trk-1', title: 'Blackbird', artist: 'The Beatles' } as never,
    });

    const response = await POST(
      new Request('http://localhost/api/spotify/send-to-strummy', { method: 'POST' })
    );

    expect(response.status).toBe(409);
    expect(logShortcutImport).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'duplicate', http_status: 409, song_title: 'Blackbird' })
    );
  });
});
