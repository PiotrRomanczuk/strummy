/**
 * GET /api/song/stats on the real database: an admin gets the numbers of the
 * library, signed in or with an API key. The refusals are in `route.unit.test.ts`.
 *
 * The library is shared with other suites, so the answer is compared with counts
 * taken before and after it, and asked for again while the two do not agree.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { isDeepStrictEqual } from 'node:util';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsSongTitle,
  seedRow,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET } from './route';

type Stats = {
  totalSongs: number;
  levelStats: Record<string, number>;
  keyStats: Record<string, number>;
  songsWithChords: number;
  songsWithAudio: number;
  recentSongs: number;
  songsWithoutChords: number;
  songsWithoutAudio: number;
  topAuthorsList: { author: string; count: number }[];
  averageSongsPerAuthor: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

describeIfRls('GET /api/song/stats as an admin', () => {
  const service = createServiceClient();
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let key: SeededApiKey | undefined;
  const songIds: string[] = [];

  const stats = async (bearer?: string) =>
    readResponse<Stats>(await GET(apiRequest('/api/song/stats', { bearer })));

  const liveSongs = () =>
    service.from('songs').select('*', { count: 'exact', head: true }).is('deleted_at', null);
  const countOf = async (songs: ReturnType<typeof liveSongs>): Promise<number> => {
    const { count, error } = await songs;
    if (error || count === null) throw new Error(`count songs failed: ${error?.message}`);
    return count;
  };

  /** The numbers the route should answer with, counted one by one in the database. */
  const counted = async () => {
    const monthAgo = new Date(Date.now() - 30 * DAY_MS).toISOString();
    const [total, advanced, inFSharpMinor, withChords, recent] = await Promise.all([
      countOf(liveSongs()),
      countOf(liveSongs().eq('level', 'advanced')),
      countOf(liveSongs().eq('key', 'F#m')),
      countOf(liveSongs().not('chords', 'is', null)),
      countOf(liveSongs().gte('created_at', monthAgo)),
    ]);
    return {
      totalSongs: total,
      advanced,
      inFSharpMinor,
      songsWithChords: withChords,
      songsWithoutChords: total - withChords,
      recentSongs: recent,
    };
  };

  beforeAll(async () => {
    admin = await createRlsUser(service, 'admin', 'song-stats');
    key = await seedApiKey(service, admin.userId, 'song-stats');
    const song = { author: 'RLS stats', level: 'advanced', key: 'F#m', chords: 'F#m E' };
    for (const row of [
      { ...song, title: rlsSongTitle('stats'), audio_files: { mp3: 'https://example.test/a.mp3' } },
      { ...song, title: rlsSongTitle('stats old'), created_at: '2001-01-01T00:00:00Z' },
      { ...song, title: rlsSongTitle('stats bin'), deleted_at: new Date().toISOString() },
    ]) {
      songIds.push(await seedRow(service, 'songs', row));
    }
  }, 60_000);

  afterAll(async () => {
    if (songIds.length > 0) await service.from('songs').delete().in('id', songIds);
    if (key) await deleteApiKeys(service, [key.id]);
    if (admin) await service.auth.admin.deleteUser(admin.userId);
  });

  it.each(['session', 'API key'])(
    'answers with the numbers of the library by %s',
    async (way) => {
      if (way === 'session') await actAs(admin!);
      else actAsAnonymous();

      const ask = () => stats(way === 'session' ? undefined : key!.key);
      let [expected, answer] = [await counted(), await ask()];
      for (let after = await counted(); !isDeepStrictEqual(after, expected);) {
        expected = after;
        answer = await ask();
        after = await counted();
      }

      expect(answer.status).toBe(200);
      const { levelStats, keyStats } = answer.json;
      expect({
        ...answer.json,
        advanced: levelStats.advanced,
        inFSharpMinor: keyStats['F#m'],
      }).toMatchObject(expected);
      const { topAuthorsList, averageSongsPerAuthor, ...json } = answer.json;
      expect(json.songsWithAudio).toBeGreaterThanOrEqual(1);
      expect(json.songsWithoutAudio).toBe(json.totalSongs - json.songsWithAudio);
      const perAuthor = topAuthorsList.map(({ count }) => count);
      expect(perAuthor[0]).toBeGreaterThanOrEqual(1);
      expect(perAuthor).toEqual([...perAuthor].sort((a, b) => b - a));
      expect(averageSongsPerAuthor).toBeGreaterThan(0);
    },
    60_000
  );

  // A song without audio holds `{}` (the column's default), which the route takes for audio.
  it.failing('counts a song without an audio file as one', async () => {
    await actAs(admin!);
    expect((await stats()).json.songsWithoutAudio).toBeGreaterThanOrEqual(1);
  });
});
