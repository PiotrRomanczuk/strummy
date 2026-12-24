/**
 * @jest-environment node
 */
import { POST } from './route';
import { createClient } from '@/lib/supabase/server';
import { searchSongsWithAI } from '@/lib/services/enhanced-spotify-search';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/services/enhanced-spotify-search', () => ({ searchSongsWithAI: jest.fn() }));

function signInAs(profile: Record<string, boolean>) {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: profile, error: null }),
  };
  jest.mocked(createClient).mockResolvedValue({
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: 'user1' } } }) },
    from: jest.fn().mockReturnValue(query),
  } as never);
}

const sync = () =>
  POST(new Request('http://localhost/api/spotify/sync/stream', { method: 'POST', body: '{}' }));

describe('POST /api/spotify/sync/stream', () => {
  beforeEach(() => jest.clearAllMocks());

  it('refuses a demo account without matching anything', async () => {
    signInAs({ is_admin: false, is_teacher: true, is_development: true });
    const res = await sync();
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      error: 'AI features are not available on demo accounts',
    });
    expect(searchSongsWithAI).not.toHaveBeenCalled();
  });

  it('refuses a student', async () => {
    signInAs({ is_admin: false, is_teacher: false, is_development: false });
    expect((await sync()).status).toBe(403);
    expect(searchSongsWithAI).not.toHaveBeenCalled();
  });
});
