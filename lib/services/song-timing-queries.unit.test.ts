/**
 * getSongTiming / recordingFromRows: the page and the card must show the same tempo and length, and a failed
 * read must never take the page down. The Supabase client is faked one layer below lib/supabase (cookies and
 * @supabase/ssr), so the lib/supabase mock ratchet does not grow.
 */

import { createServerClient } from '@supabase/ssr';

import { logger } from '@/lib/logger';

import { getSongTiming, recordingFromRows } from './song-timing-queries';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('next/headers', () => ({
  cookies: jest.fn().mockResolvedValue({ get: () => undefined, getAll: () => [], set: jest.fn() }),
}));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));
// React's request cache is a no-op outside a render, so each call hits the fake client.

type Result = { data: unknown; error: unknown };

function fakeClient(results: Record<string, Result>) {
  return {
    from: (table: string) => {
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: () => Promise.resolve(results[table] ?? { data: null, error: null }),
      };
      return chain;
    },
  };
}

const ANALYSIS = {
  source_url: 'https://www.youtube.com/watch?v=abc123',
  updated_at: '2026-11-23T10:00:00+00:00',
  created: '2026-11-22',
  duration_s: 200,
  bpm: 100,
};
const SEGMENTS = {
  recording_url: 'https://www.youtube.com/watch?v=abc123',
  feel: 'half_time',
  felt_bpm: 50,
};

const env = process.env;
beforeAll(() => {
  process.env = {
    ...env,
    NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
    NEXT_PUBLIC_SUPABASE_LOCAL_URL: '',
    NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: '',
  };
});
afterAll(() => {
  process.env = env;
});
beforeEach(() => jest.clearAllMocks());

describe('recordingFromRows', () => {
  it('returns null without a usable analysis', () => {
    expect(recordingFromRows(null, null)).toBeNull();
    expect(recordingFromRows({ source_url: 5 }, null)).toBeNull();
  });

  it('reads the measured facts and no felt tempo without segments', () => {
    expect(recordingFromRows(ANALYSIS, null)).toEqual({
      bpm: 100,
      feltBpm: null,
      durationSeconds: 200,
      analysedOn: '2026-11-22',
      sourceUrl: ANALYSIS.source_url,
    });
  });

  it('takes the felt tempo of a half-time feel heard in the same recording', () => {
    expect(recordingFromRows(ANALYSIS, SEGMENTS)?.feltBpm).toBe(50);
  });

  it('ignores a half-time feel heard in another recording or a normal feel', () => {
    const other = { ...SEGMENTS, recording_url: 'https://www.youtube.com/watch?v=zzz999' };
    expect(recordingFromRows(ANALYSIS, other)?.feltBpm).toBeNull();
    expect(recordingFromRows(ANALYSIS, { ...SEGMENTS, feel: 'straight' })?.feltBpm).toBeNull();
  });

  it('falls back to updated_at for the date and to nulls for missing measurements', () => {
    const facts = recordingFromRows(
      { source_url: null, updated_at: '2026-11-23T10:00:00+00:00' },
      null
    );
    expect(facts).toEqual({
      bpm: null,
      feltBpm: null,
      durationSeconds: null,
      analysedOn: '2026-11-23T10:00:00+00:00',
      sourceUrl: null,
    });
    expect(recordingFromRows({ source_url: null }, null)?.analysedOn).toBeNull();
  });
});

describe('getSongTiming', () => {
  const use = (results: Record<string, Result>) =>
    (createServerClient as jest.Mock).mockReturnValue(fakeClient(results));

  it("returns the song's own values when it has no analysis", async () => {
    use({ songs: { data: { tempo: 90, duration_ms: 180000 }, error: null } });
    const timing = await getSongTiming('song-1');
    expect(timing?.durationSeconds).toBe(180);
    expect(timing?.lengthSource).toBe('song');
    expect(timing?.songBpm).toBe(90);
    expect(timing?.sourceUrl).toBeNull();
  });

  it('uses the recording when the analysis is readable', async () => {
    use({
      songs: { data: { tempo: 90, duration_ms: 180000 }, error: null },
      song_analyses: { data: ANALYSIS, error: null },
      song_segments: { data: SEGMENTS, error: null },
    });
    const timing = await getSongTiming('song-2');
    expect(timing?.lengthSource).toBe('recording');
    expect(timing?.durationSeconds).toBe(200);
    expect(timing?.analysedOn).toBe('2026-11-22');
    expect(timing?.sourceUrl).toBe(ANALYSIS.source_url);
  });

  it('falls back to the song when the analysis read errors (student under RLS)', async () => {
    use({
      songs: { data: { tempo: 90, duration_ms: 180000 }, error: null },
      song_analyses: { data: ANALYSIS, error: { message: 'denied' } },
    });
    const timing = await getSongTiming('song-3');
    expect(timing?.lengthSource).toBe('song');
    expect(timing?.sourceUrl).toBeNull();
  });

  it('returns null when the song row is missing or malformed', async () => {
    use({ songs: { data: null, error: null } });
    expect(await getSongTiming('song-4')).toBeNull();
    use({ songs: { data: { tempo: 'fast', duration_ms: null }, error: null } });
    expect(await getSongTiming('song-5')).toBeNull();
  });

  it('never throws: a failed client falls back to null and logs a warning', async () => {
    (createServerClient as jest.Mock).mockImplementation(() => {
      throw new Error('boom');
    });
    expect(await getSongTiming('song-6')).toBeNull();
    expect(logger.warn).toHaveBeenCalledWith(
      '[song-timing] fetch failed',
      expect.objectContaining({ songId: 'song-6' })
    );
  });
});
