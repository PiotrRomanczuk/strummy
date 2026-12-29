/** Spotify matching while AI is switched off: plain queries and a similarity score, no model. */
import { searchTracks } from '@/lib/spotify';

import { analyzeAndNormalizeSong } from './ai-song-matching';
import {
  generateMatchReport,
  searchSongWithAI,
  searchSongsWithAI,
} from './enhanced-spotify-search';

jest.mock('@/lib/spotify', () => ({ searchTracks: jest.fn() }));
jest.mock('./ai-song-matching', () => ({
  analyzeAndNormalizeSong: jest.fn(),
  generateSearchQueries: jest.fn(),
  scoreMatch: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

const search = jest.mocked(searchTracks);
const song = { id: 's1', title: 'Wonderwall', author: 'Oasis' } as never;
const track = (name: string, artist: string, popularity = 80) => ({
  name,
  artists: [{ name: artist }],
  popularity,
});
const found = (...items: unknown[]) => ({ tracks: { items } }) as never;

/** Runs a search with its rate-limit pauses skipped. */
async function settled<T>(promise: Promise<T>): Promise<T> {
  await jest.runAllTimersAsync();
  return promise;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  process.env.NEXT_PUBLIC_AI_ENABLED = 'false';
});
afterEach(() => {
  jest.useRealTimers();
  process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
});

it('finds the closest track with the first plain query and asks no model', async () => {
  search.mockResolvedValue(
    found(track('Champagne Supernova', 'Oasis'), track('Wonderwall', 'Oasis'))
  );

  const result = await settled(searchSongWithAI(song, { enableAIAnalysis: true }));

  expect(analyzeAndNormalizeSong).not.toHaveBeenCalled();
  expect(search.mock.calls).toEqual([['track:"Wonderwall" artist:"Oasis"']]);
  expect(result).toMatchObject({
    queriesUsed: 1,
    match: { found: true, confidence: 98, track: { name: 'Wonderwall' } },
  });
  expect(result.match.suggestions).toEqual([
    expect.stringMatching(/^Champagne Supernova by Oasis \(\d+%\)$/),
  ]);
});

it('tries every query, past one that fails, and says when nothing was found', async () => {
  search.mockRejectedValueOnce(new Error('429')).mockResolvedValue(found());

  const result = await settled(searchSongWithAI(song));

  expect(search).toHaveBeenCalledTimes(4);
  expect(result).toMatchObject({ queriesUsed: 4, match: { found: false, confidence: 0 } });
});

it('goes through a list in order, reports progress and sums it up', async () => {
  const other = { id: 's2', title: 'Etiuda', author: null } as never;
  search.mockImplementation(async (query) =>
    String(query).includes('Wonderwall') ? found(track('Wonderwall', 'Oasis')) : found()
  );
  const onProgress = jest.fn();

  const results = await settled(searchSongsWithAI([song, other], {}, onProgress));

  expect(results.map((r) => r.match.found)).toEqual([true, false]);
  expect(onProgress.mock.calls.map(([p]) => [p.completed, p.total])).toEqual([
    [1, 2],
    [2, 2],
  ]);
  const report = generateMatchReport(results);
  expect(report).toContain('**High confidence matches (≥70%)**: 1 (50%)');
  expect(report).toContain('### "Etiuda"');
});
