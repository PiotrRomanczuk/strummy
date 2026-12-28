/**
 * Song Form Server Action Tests
 *
 * Covers createSongAction: Zod validation, form-data coercion
 * (numbers, nullables), insert error handling, and redirect on success.
 *
 * @see app/actions/song-form.ts
 */

import { createSongAction } from '../song-form';
import type { SongFormState } from '@/schemas/SongFormSchema';

const mockRedirect = jest.fn();
jest.mock('next/navigation', () => ({
  redirect: (path: string) => mockRedirect(path),
}));

// createSongAction now resolves roles to enforce the demo-account guard.
const mockGetUserWithRolesSSR = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockGetUserWithRolesSSR(),
}));

const mockLoggerError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
    info: jest.fn(),
  },
}));

type InsertResult = {
  data: { id: string } | null;
  error: { message: string; code: string } | null;
};

const mockInsert = jest.fn();
let mockInsertResult: InsertResult;
let mockExistingSong: { id: string } | null = null;
const mockDuplicateFilter = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: () => ({
        // Duplicate-check chain: .select().filter().filter().is().limit().maybeSingle()
        select: () => {
          const chain = {
            filter: (...args: unknown[]) => {
              mockDuplicateFilter(...args);
              return chain;
            },
            is: () => chain,
            limit: () => chain,
            maybeSingle: () => Promise.resolve({ data: mockExistingSong, error: null }),
          };
          return chain;
        },
        insert: (payload: unknown) => {
          mockInsert(payload);
          return {
            select: () => ({ single: () => Promise.resolve(mockInsertResult) }),
          };
        },
      }),
    })
  ),
}));

const emptyState: SongFormState = {};

function buildFormData(entries: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.append(key, value);
  }
  return formData;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockInsertResult = { data: { id: 'song-1' }, error: null };
  mockExistingSong = null;
  // A normal (non-demo) teacher unless a test says otherwise.
  mockGetUserWithRolesSSR.mockResolvedValue(TEACHER);
});

const TEACHER = { user: { id: 'u-1' }, isTeacher: true, isAdmin: false, isDevelopment: false };

describe('createSongAction', () => {
  it('refuses a demo account before validating or inserting', async () => {
    // The action had no guard and relied on RLS, which lets a demo TEACHER
    // insert — so "create a song" was the one mutation a demo user could
    // complete. Checked ahead of validation: a blocked account is refused
    // whatever it sends, and gets no payload feedback.
    mockGetUserWithRolesSSR.mockResolvedValue({ ...TEACHER, isDevelopment: true });

    const result = await createSongAction(emptyState, buildFormData({}));

    expect(result.errors?._form).toBe('demo_blocked');
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it.each([
    ['a student', { user: { id: 'u-2' }, isTeacher: false, isAdmin: false, isDevelopment: false }],
    ['a signed-out caller', { user: null, isTeacher: false, isAdmin: false, isDevelopment: false }],
  ])('refuses %s with forbidden', async (_who, roles) => {
    mockGetUserWithRolesSSR.mockResolvedValue(roles);

    const result = await createSongAction(emptyState, buildFormData({ title: 'X' }));

    expect(result.errors).toEqual({ _form: 'forbidden' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('lets an admin create a song', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...TEACHER, isTeacher: false, isAdmin: true });
    const formData = buildFormData({ title: 'A', author: 'B', level: 'beginner' });

    await createSongAction(emptyState, formData);

    expect(mockInsert).toHaveBeenCalled();
  });

  it('returns url_invalid for a malformed link', async () => {
    const formData = buildFormData({
      title: 'A',
      author: 'B',
      level: 'beginner',
      youtube_url: 'not a url',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result.errors?.youtube_url).toBe('url_invalid');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('inserts a fully-populated song and redirects to its page', async () => {
    const formData = buildFormData({
      title: '  Wonderwall  ',
      author: 'Oasis',
      level: 'beginner',
      key: 'Am',
      capo_fret: '2',
      tempo: '87',
      chords: 'Em G D A',
      strumming_pattern: 'D D U - U D',
      notes: 'Strumming pattern: DDU UDU',
      lyrics_with_chords: '[Verse]\nEm       G\nToday is gonna be the day',
      tab_notation: '[Intro]\ne|---0---|',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result).toBeUndefined();
    expect(mockInsert).toHaveBeenCalledWith({
      title: 'Wonderwall',
      author: 'Oasis',
      level: 'beginner',
      key: 'Am',
      capo_fret: 2,
      tempo: 87,
      time_signature: null,
      release_year: null,
      chords: 'Em G D A',
      strumming_pattern: 'D D U - U D',
      notes: 'Strumming pattern: DDU UDU',
      lyrics_with_chords: '[Verse]\nEm       G\nToday is gonna be the day',
      tab_notation: '[Intro]\ne|---0---|',
      category: null,
      youtube_url: null,
      spotify_link_url: null,
      ultimate_guitar_link: null,
      tiktok_short_url: null,
      cover_image_url: null,
      is_draft: false,
    });
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/songs/song-1');
  });

  it('coerces empty and non-numeric numbers plus blank text to null', async () => {
    const formData = buildFormData({
      title: 'Minimal',
      author: 'Anon',
      level: 'advanced',
      key: 'C',
      capo_fret: '', // empty string → null
      tempo: 'not-a-number', // NaN → null
      notes: '   ', // whitespace-only → null
      // chords omitted → null
    });

    await createSongAction(emptyState, formData);

    expect(mockInsert).toHaveBeenCalledWith({
      title: 'Minimal',
      author: 'Anon',
      level: 'advanced',
      key: 'C',
      capo_fret: null,
      tempo: null,
      time_signature: null,
      release_year: null,
      chords: null,
      strumming_pattern: null,
      notes: null,
      lyrics_with_chords: null,
      tab_notation: null,
      category: null,
      youtube_url: null,
      spotify_link_url: null,
      ultimate_guitar_link: null,
      tiktok_short_url: null,
      cover_image_url: null,
      is_draft: false,
    });
  });

  it('treats absent numeric fields as null', async () => {
    const formData = buildFormData({
      title: 'Bare',
      author: 'Anon',
      level: 'intermediate',
      key: 'G',
    });

    await createSongAction(emptyState, formData);

    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ capo_fret: null, tempo: null })
    );
  });

  it('returns field errors for an empty form without inserting', async () => {
    const result = await createSongAction(emptyState, new FormData());

    expect(result.errors).toBeDefined();
    expect(result.errors?.title).toBe('title_required');
    expect(result.errors?.author).toBe('author_required');
    expect(result.errors?.level).toBeDefined();
    // Key is optional ("don't know" saves null); level must be chosen.
    expect(result.errors?.level).toBe('level_required');
    expect(result.errors?.key).toBeUndefined();
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('rejects out-of-range capo_fret and tempo', async () => {
    const formData = buildFormData({
      title: 'Range Test',
      author: 'Anon',
      level: 'beginner',
      key: 'D',
      capo_fret: '25',
      tempo: '400',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result.errors?.capo_fret).toBe('invalid');
    expect(result.errors?.tempo).toBe('invalid');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('rejects a duplicate title+author instead of inserting another copy', async () => {
    // Regression: manual creation had no duplicate check (unlike the CSV
    // importer's find_similar_songs fuzzy match), so the same song could be
    // entered repeatedly — production ended up with 3x "Wonderwall" by Oasis.
    mockExistingSong = { id: 'existing-song-1' };
    const formData = buildFormData({
      title: 'Wonderwall',
      author: 'Oasis',
      level: 'beginner',
      key: 'G',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result.errors?._form).toBe('duplicate');
    expect(mockDuplicateFilter.mock.calls).toEqual([
      ['title', 'imatch', '^Wonderwall$'],
      ['author', 'imatch', '^Oasis$'],
    ]);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('allows the same title with a different author', async () => {
    mockExistingSong = null;
    const formData = buildFormData({
      title: 'Hallelujah',
      author: 'Jeff Buckley',
      level: 'intermediate',
      key: 'C',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result).toBeUndefined();
    expect(mockInsert).toHaveBeenCalled();
    expect(mockRedirect).toHaveBeenCalledWith('/dashboard/songs/song-1');
  });

  it('returns a form-level error and logs when the insert fails', async () => {
    mockInsertResult = {
      data: null,
      error: { message: 'permission denied', code: '42501' },
    };
    const formData = buildFormData({
      title: 'Blocked',
      author: 'Anon',
      level: 'beginner',
      key: 'E',
    });

    const result = await createSongAction(emptyState, formData);

    expect(result.errors?._form).toBe('save_failed');
    expect(mockLoggerError).toHaveBeenCalledWith('[song-form] insert error', {
      error: 'permission denied',
      code: '42501',
    });
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
