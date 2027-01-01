/** POST /api/spotify/send-to-strummy on the real database. Only Spotify is faked. */
import '@/tests/helpers/no-log-persist';

import { createRlsUser, createServiceClient, describeIfRls, updateRow } from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { POST } from './route';

const token = `rls-shortcut-${Date.now().toString(36)}`;
const track = { id: token, title: token, artist: 'RLS Artist' };

jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn(async () => track) }));
jest.mock('@/lib/spotify', () => ({
  getTrack: jest.fn(async () => ({
    id: token,
    name: token,
    artists: [{ id: 'a1', name: 'RLS Artist' }],
    album: { name: 'RLS', images: [], release_date: '2026-01-01' },
    duration_ms: 138_000,
    external_urls: { spotify: `https://open.spotify.com/track/${token}` },
  })),
  getAudioFeatures: jest.fn(async () => {
    throw new Error('not available');
  }),
}));

describeIfRls('Apple Shortcut import log on the real database', () => {
  let service: ReturnType<typeof createServiceClient>;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let key: SeededApiKey;

  const send = () =>
    POST(apiRequest('/api/spotify/send-to-strummy', { method: 'POST', bearer: key.key }));

  beforeAll(async () => {
    service = createServiceClient();
    admin = await createRlsUser(service, 'admin', 'shortcut');
    // Demo accounts are stopped by the mutation guard before the import.
    await updateRow(service, 'profiles', admin.id, { is_development: false });
    key = await seedApiKey(service, admin.userId, 'shortcut');
  }, 60_000);

  afterAll(async () => {
    if (!admin) return;
    await service.from('apple_shortcut_song_import_log').delete().eq('spotify_track_id', token);
    await service.from('songs').delete().eq('created_by', admin.id);
    if (key) await deleteApiKeys(service, [key.id]);
    await service.auth.admin.deleteUser(admin.userId);
  });

  it('writes a row that points at the added song', async () => {
    expect((await send()).status).toBe(201);

    const { data: song } = await service.from('songs').select('id').eq('created_by', admin.id);
    const { data: rows } = await service
      .from('apple_shortcut_song_import_log')
      .select('user_id, source, status, http_status, song_id')
      .eq('spotify_track_id', token);
    expect(rows).toEqual([
      {
        user_id: admin.userId,
        source: 'shortcut',
        status: 'success',
        http_status: 201,
        song_id: song?.[0].id,
      },
    ]);
  });
});
