/**
 * GET /api/song/search on the real database: which songs a role finds, by what, and how the answer is paged. That a
 * deleted song is not found by an admin either is in lib/testing/rls/song-form-limits.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, deleteApiKeys, readResponse, seedApiKey } from '@/lib/testing/rls/api-request';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { GET } from './route';

type Found = { songs: { id: string }[]; pagination: Record<string, number> };

const token = `srch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const author = `Żółć ${token}`;
const otherAuthor = `RLS ${token}`;

/** Their dates are a minute apart, in this order; the answer lists the newest first. */
const SONGS = {
  first: { level: 'beginner', key: 'C', chords: `Am F ${token}x` },
  second: { level: 'advanced', key: 'Am', audio_files: { backing: 'https://example.com/a.mp3' } },
  third: { level: 'advanced', key: 'C', author: otherAuthor },
  draft: { is_draft: true },
  deleted: { deleted_at: '2026-02-01T00:00:00Z' },
};
type Label = keyof typeof SONGS;
/** Written in another order, so that only the date a song was added gives the right list. */
const WRITTEN: Label[] = ['second', 'draft', 'first', 'deleted', 'third'];

describeIfRls('/api/song/search on the real database', () => {
  let fx: TwoTeacherFixture;
  const id = {} as Record<Label, string>;

  const search = async (query: Record<string, string>, bearer?: string) =>
    readResponse<Found>(
      await GET(apiRequest(`/api/song/search?${new URLSearchParams(query)}`, { bearer }))
    );
  /** The labels of the songs found, in the order of the answer. */
  const found = async (query: Record<string, string> = {}) => {
    const { status, json } = await search({ q: token, ...query });
    expect(status).toBe(200);
    return json.songs.map((song) =>
      Object.keys(id).find((label) => id[label as Label] === song.id)
    );
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Minutes, not days: every run deletes test songs older than two hours.
    const start = Date.now() - 10 * 60_000;
    for (const label of WRITTEN) {
      const minutes = Object.keys(SONGS).indexOf(label);
      id[label] = await seedRow(fx.service, 'songs', {
        title: rlsSongTitle(`${token} ${label}`),
        author,
        created_at: new Date(start + minutes * 60_000).toISOString(),
        ...SONGS[label],
      });
    }
  }, 60_000);

  beforeEach(() => actAs(fx.teacherA));

  afterAll(async () => {
    if (!fx) return;
    const { error } = await fx.service.from('songs').delete().in('author', [author, otherAuthor]);
    if (error) throw new Error(`songs cleanup failed: ${error.message}`);
    await fx.cleanup();
  });

  it('refuses a visitor', async () => {
    actAsAnonymous();
    expect((await search({ q: token })).status).toBe(401);
  });

  it('finds drafts for a teacher and not for a student; a deleted song for neither', async () => {
    expect(await found()).toEqual(['draft', 'third', 'second', 'first']);
    await actAs(fx.studentA1);
    expect(await found()).toEqual(['third', 'second', 'first']);
  });

  it.each<[string, Record<string, string>, Label[]]>([
    ['a part of the title, in any letter case', { q: `${token.toUpperCase()} SEC` }, ['second']],
    ['a part of the author', { q: `żółć ${token}`, key: 'Am' }, ['second']],
    ['a part of the chords', { q: `am f ${token}x` }, ['first']],
    ['the level', { level: 'advanced' }, ['third', 'second']],
    ['the level and the key', { level: 'advanced', key: 'C' }, ['third']],
    ['the author box as well as the text', { author: 'żółć', level: 'advanced' }, ['second']],
    ['chords', { hasChords: 'true' }, ['first']],
    ['text that nothing contains', { q: `${token} no such song` }, []],
  ])('finds songs by %s', async (_what, query, expected) => {
    expect(await found(query)).toEqual(expected);
  });

  it('a condition typed into the search finds nothing, it does not widen the search', async () => {
    expect(await found({ q: `no such song,author.eq.${author}` })).toEqual([]);
  });

  it('gives the page asked for, with the number of songs and pages', async () => {
    const { json } = await search({ q: token, page: '2', limit: '3' });
    expect(json.songs.map((song) => song.id)).toEqual([id.first]);
    expect(json.pagination).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });
  });

  it('refuses a page that cannot be', async () => {
    expect((await search({ q: token, page: '0' })).status).toBe(400);
  });

  it('a search the database fails is an error, not an empty list', async () => {
    const answer = await withFailingRequest({ table: 'songs' }, () => search({ q: token }));
    expect(answer).toEqual({ status: 500, json: { error: expect.any(String) } });
  });

  // Known fault: the text of the database is sent on.
  it.failing('a failed search answers with a fixed text', async () => {
    const answer = await withFailingRequest({ table: 'songs' }, () => search({ q: token }));
    expect(JSON.stringify(answer.json)).not.toContain('request failed by the test');
  });

  // Known fault: a song without recordings holds an empty object, which the filter takes for one.
  it.failing('finds only songs with a recording when asked to', async () => {
    expect(await found({ hasAudio: 'true' })).toEqual(['second']);
  });

  // Known fault: the key is accepted, but the songs are read without an account, so none are found.
  it.failing('finds songs for a caller with an API key', async () => {
    actAsAnonymous();
    const key = await seedApiKey(fx.service, fx.teacherA.userId, token);
    try {
      const { json } = await search({ q: token }, key.key);
      expect(json.songs.map((song) => song.id)).toContain(id.third);
    } finally {
      await deleteApiKeys(fx.service, [key.id]);
    }
  });
});
