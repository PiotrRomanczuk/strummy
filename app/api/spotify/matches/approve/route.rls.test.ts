/**
 * Spotify matches on the real database: approving a match (`approve`, and
 * `action` with action=approve) copies the match row's Spotify data onto the
 * song, a field the match does not have keeps the song's own value, and a sync
 * stores its pending match under the columns `spotify_matches` really has.
 *
 * Real route handlers, a real admin session (`actAs`), rows read back with
 * the service role. Only Spotify itself is faked (`searchTracks`, the external
 * API). The sync goes through `sync/stream` with `songIds`: on the shared dev
 * stack an unscoped sync would work through every song without a Spotify link.
 *
 * @see app/api/spotify/matches/approve/route.ts
 * @see app/api/spotify/matches/action/route.ts
 * @see app/api/spotify/sync/stream/route.ts
 * @see app/api/spotify/spotify-match.helpers.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { searchTracks } from '@/lib/spotify';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  type SeededUser,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { POST as matchAction } from '@/app/api/spotify/matches/action/route';
import { POST as syncStream } from '@/app/api/spotify/sync/stream/route';
import { POST as approve } from './route';

jest.mock('@/lib/spotify', () => ({
  ...jest.requireActual('@/lib/spotify'),
  searchTracks: jest.fn(),
}));

type Actor = Omit<SeededUser, 'client'>;

describeIfRls('Spotify matches — approve and sync on the real database', () => {
  let service: ReturnType<typeof createServiceClient>;
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const songIds: string[] = [];
  let admin: Actor;
  let teacher: Actor;

  const seedSong = async (label: string, values: Record<string, unknown> = {}) => {
    const id = await seedRow(service, 'songs', {
      title: rlsSongTitle(`spotify-${label}-${token}`),
      ...values,
    });
    songIds.push(id);
    return id;
  };
  const seedMatch = (songId: string, values: Record<string, unknown>) =>
    seedRow(service, 'spotify_matches', {
      song_id: songId,
      track_id: `rls${token}${songIds.length}`,
      track_name: 'RLS track',
      confidence_score: 70,
      search_query: `rls ${token}`,
      status: 'pending',
      ...values,
    });
  const readSong = async (id: string) => {
    const { data, error } = await service
      .from('songs')
      .select('spotify_link_url, release_year, author, duration_ms, cover_image_url')
      .eq('id', id)
      .single();
    if (error) throw new Error(`read song failed: ${error.message}`);
    return data;
  };
  const approveAs = async (matchId: string, songId: string) =>
    readResponse(
      await approve(apiRequest('/api/spotify/matches/approve', { body: { matchId, songId } }))
    );

  beforeAll(async () => {
    service = createServiceClient();
    // The routes refuse demo accounts before anything else; real accounts it is.
    admin = await createRlsUser(service, 'admin', `spotify-${token}`, { is_development: false });
    teacher = await createRlsUser(service, 'teacher', `spotify-${token}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    const failures: string[] = [];
    // Matches first: `reviewed_by` points at the admin's profile and does not cascade.
    if (songIds.length > 0) {
      const matches = await service.from('spotify_matches').delete().in('song_id', songIds);
      if (matches.error) failures.push(`spotify_matches: ${matches.error.message}`);
      const songs = await service.from('songs').delete().in('id', songIds);
      if (songs.error) failures.push(`songs: ${songs.error.message}`);
    }
    for (const person of [admin, teacher]) {
      if (!person) continue;
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it("approving sets the song's link, year, author, length and cover from the match row", async () => {
    const songId = await seedSong('approve', { author: 'RLS own author' });
    const matchId = await seedMatch(songId, {
      artist_name: 'Queen',
      url: `https://open.spotify.com/track/rls${token}a`,
      duration_ms: 354000,
      release_date: '1975-10-31',
      cover_image_url: `https://i.scdn.co/image/rls-${token}-a`,
    });

    await actAs(admin);
    const { status, json } = await approveAs(matchId, songId);

    expect(status).toBe(200);
    expect(json).toEqual({ success: true, message: 'Match approved and song updated' });
    expect(await readSong(songId)).toEqual({
      spotify_link_url: `https://open.spotify.com/track/rls${token}a`,
      release_year: 1975,
      author: 'Queen',
      duration_ms: 354000,
      cover_image_url: `https://i.scdn.co/image/rls-${token}-a`,
    });
    const { data: match } = await service
      .from('spotify_matches')
      .select('status, reviewed_by')
      .eq('id', matchId)
      .single();
    expect(match).toEqual({ status: 'approved', reviewed_by: admin.id });
  });

  it('a teacher is refused with 403 and the match and the song stay as they were', async () => {
    const songId = await seedSong('teacher', { author: 'RLS teacher-own author' });
    const matchId = await seedMatch(songId, {
      artist_name: 'Queen',
      url: `https://open.spotify.com/track/rls${token}t`,
    });

    await actAs(teacher);
    const { status } = await approveAs(matchId, songId);

    expect(status).toBe(403);
    const { data: match } = await service
      .from('spotify_matches')
      .select('status, reviewed_by')
      .eq('id', matchId)
      .single();
    expect(match).toEqual({ status: 'pending', reviewed_by: null });
    expect((await readSong(songId)).spotify_link_url).toBeNull();
  });

  it('a match without a release date, length or cover keeps the values the song has', async () => {
    const own = {
      author: 'RLS kept author',
      release_year: 1991,
      duration_ms: 200000,
      cover_image_url: `https://example.com/rls-${token}-own.jpg`,
    };
    const songId = await seedSong('keep', own);
    const matchId = await seedMatch(songId, {
      artist_name: 'Nirvana',
      url: `https://open.spotify.com/track/rls${token}b`,
      release_date: null,
      duration_ms: null,
      cover_image_url: null,
    });

    await actAs(admin);
    expect((await approveAs(matchId, songId)).status).toBe(200);

    expect(await readSong(songId)).toEqual({
      ...own,
      author: 'Nirvana',
      spotify_link_url: `https://open.spotify.com/track/rls${token}b`,
    });
  });

  it('the action route approves through the same mapping', async () => {
    const songId = await seedSong('action', { release_year: 2001, duration_ms: 100000 });
    const matchId = await seedMatch(songId, {
      artist_name: 'Radiohead',
      url: `https://open.spotify.com/track/rls${token}c`,
      release_date: '1997-05-21',
    });

    await actAs(admin);
    const { status, json } = await readResponse(
      await matchAction(
        apiRequest('/api/spotify/matches/action', { body: { matchId, action: 'approve' } })
      )
    );

    expect(status).toBe(200);
    expect(json).toMatchObject({ success: true, action: 'approved' });
    expect(await readSong(songId)).toEqual({
      spotify_link_url: `https://open.spotify.com/track/rls${token}c`,
      release_year: 1997,
      author: 'Radiohead',
      duration_ms: 100000,
      cover_image_url: null,
    });
  });

  it('a sync stores the pending match from (fake) Spotify under the real column names', async () => {
    const author = `RLS sync author ${token}`;
    const songId = await seedSong('sync', { author });
    const title = rlsSongTitle(`spotify-sync-${token}`);
    const track = {
      id: `rlsTrack${token}`,
      name: title,
      artists: [{ name: 'Unrelated Band' }],
      album: {
        name: 'RLS Album',
        release_date: '1984-06-04',
        images: [{ url: `https://i.scdn.co/image/rls-${token}-sync`, height: 640, width: 640 }],
      },
      external_urls: { spotify: `https://open.spotify.com/track/rls${token}sync` },
      duration_ms: 245000,
      popularity: 0,
      preview_url: null,
    };
    // Exact title, different artist: a score for review (20–84), not an automatic update.
    jest.mocked(searchTracks).mockImplementation(async (query: string) => ({
      tracks: { items: query.includes(token) ? [track] : [] },
    }));

    await actAs(admin);
    const response = await syncStream(
      apiRequest('/api/spotify/sync/stream', {
        body: { songIds: [songId], enableAI: false, minConfidence: 20 },
      })
    );
    const events = (await response.text())
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice('data: '.length)) as Record<string, unknown>);

    expect(searchTracks).toHaveBeenCalled();
    expect(events.at(-1)).toMatchObject({
      type: 'complete',
      results: { total: 1, pending: 1, failed: 0, updated: 0 },
    });
    const { data: rows, error } = await service
      .from('spotify_matches')
      .select(
        'track_id, track_name, artist_name, album_name, url, preview_url, cover_image_url, duration_ms, release_date, popularity, status'
      )
      .eq('song_id', songId);
    expect(error).toBeNull();
    expect(rows).toEqual([
      {
        track_id: track.id,
        track_name: title,
        artist_name: 'Unrelated Band',
        album_name: 'RLS Album',
        url: track.external_urls.spotify,
        preview_url: null,
        cover_image_url: track.album.images[0].url,
        duration_ms: 245000,
        release_date: '1984-06-04',
        popularity: 0,
        status: 'pending',
      },
    ]);
    // The song itself is untouched until someone approves the match.
    expect((await readSong(songId)).spotify_link_url).toBeNull();
  });
});
