/**
 * Song Edit Server Action Tests
 *
 * Covers updateSongAction: Zod validation (uuid id, enums, ranges),
 * form-data coercion, update error handling, and revalidate + redirect
 * on success.
 *
 * @see app/actions/song-edit.ts
 */

import { updateSongAction } from '../song-edit';
import type { SongFormState } from '@/schemas/SongFormSchema';

const mockGetUserWithRolesSSR = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockGetUserWithRolesSSR(),
}));

const TEACHER = { user: { id: 'u-1' }, isTeacher: true, isAdmin: false, isDevelopment: false };

const mockRedirect = jest.fn();
jest.mock('next/navigation', () => ({
  redirect: (path: string) => mockRedirect(path),
}));

const mockRevalidatePath = jest.fn();
jest.mock('next/cache', () => ({
  revalidatePath: (path: string) => mockRevalidatePath(path),
}));

const mockLoggerError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLoggerError(...args),
    warn: jest.fn(),
    info: jest.fn(),
  },
}));

type UpdateResult = {
  data?: { id: string }[] | null;
  error: { message: string; code: string } | null;
};

const mockUpdate = jest.fn();
const mockEq = jest.fn();
let mockUpdateResult: UpdateResult;

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      from: () => ({
        update: (payload: unknown) => {
          mockUpdate(payload);
          return {
            eq: (field: string, value: string) => {
              mockEq(field, value);
              // The action reads the row back: no row means nothing was saved.
              const rows = { data: [{ id: value }], ...mockUpdateResult };
              return { is: () => ({ select: () => Promise.resolve(rows) }) };
            },
          };
        },
      }),
    })
  ),
}));

const SONG_ID = '550e8400-e29b-41d4-a716-446655440000';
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
  mockUpdateResult = { error: null };
  mockGetUserWithRolesSSR.mockResolvedValue(TEACHER);
});

describe('updateSongAction', () => {
  it.each([
    ['a student', { user: { id: 'u-2' }, isTeacher: false, isAdmin: false, isDevelopment: false }],
    ['a signed-out caller', { user: null, isTeacher: false, isAdmin: false, isDevelopment: false }],
  ])('refuses %s with forbidden before touching the song', async (_who, roles) => {
    mockGetUserWithRolesSSR.mockResolvedValue(roles);

    const result = await updateSongAction(emptyState, buildFormData({ id: SONG_ID }));

    expect(result.errors).toEqual({ _form: 'forbidden' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('blocks a demo teacher with demo_blocked', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...TEACHER, isDevelopment: true });

    const result = await updateSongAction(emptyState, buildFormData({ id: SONG_ID }));

    expect(result.errors).toEqual({ _form: 'demo_blocked' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('updates the song, revalidates, and redirects on success', async () => {
    const formData = buildFormData({
      id: SONG_ID,
      title: '  Wonderwall  ',
      author: 'Oasis',
      level: 'beginner',
      key: 'Am',
      capo_fret: '2',
      tempo: '87',
      chords: 'Em G D A',
      strumming_pattern: 'D D U - U D',
      lyrics_with_chords: '[Verse]\nEm       G\nToday is gonna be the day',
      tab_notation: '[Intro]\ne|---0---|',
      notes: '  Watch the 7th-fret capo change  ',
    });

    const result = await updateSongAction(emptyState, formData);

    expect(result).toBeUndefined();
    expect(mockUpdate).toHaveBeenCalledWith({
      is_draft: false,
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
      cover_image_url: null,
      category: null,
      youtube_url: null,
      spotify_link_url: null,
      ultimate_guitar_link: null,
      tiktok_short_url: null,
      lyrics_with_chords: '[Verse]\nEm       G\nToday is gonna be the day',
      tab_notation: '[Intro]\ne|---0---|',
      notes: 'Watch the 7th-fret capo change',
    });
    expect(mockEq).toHaveBeenCalledWith('id', SONG_ID);
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/songs/${SONG_ID}`);
    expect(mockRedirect).toHaveBeenCalledWith(`/dashboard/songs/${SONG_ID}`);
  });

  it('coerces empty/non-numeric numbers and blank text to null', async () => {
    const formData = buildFormData({
      id: SONG_ID,
      title: 'Minimal',
      author: 'Anon',
      level: 'advanced',
      key: 'C',
      capo_fret: '', // empty string → null
      tempo: 'not-a-number', // NaN → null
      chords: '   ', // whitespace-only → null
      // lyrics_with_chords omitted → null
    });

    await updateSongAction(emptyState, formData);

    expect(mockUpdate).toHaveBeenCalledWith({
      is_draft: false,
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
      cover_image_url: null,
      category: null,
      youtube_url: null,
      spotify_link_url: null,
      ultimate_guitar_link: null,
      tiktok_short_url: null,
      lyrics_with_chords: null,
      tab_notation: null,
      notes: null,
    });
  });

  it('treats absent numeric fields as null', async () => {
    const formData = buildFormData({
      id: SONG_ID,
      title: 'Bare',
      author: 'Anon',
      level: 'intermediate',
      key: 'G',
    });

    await updateSongAction(emptyState, formData);

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ capo_fret: null, tempo: null })
    );
  });

  it('returns field errors for an empty form without updating', async () => {
    const result = await updateSongAction(emptyState, new FormData());

    expect(result.errors).toBeDefined();
    expect(result.errors?.id).toBeDefined(); // '' is not a uuid
    expect(result.errors?.title).toBeDefined();
    expect(result.errors?.author).toBeDefined();
    expect(result.errors?.level).toBeDefined();
    // Key is optional ("don't know" saves null); level must be chosen.
    expect(result.errors?.level).toBe('level_required');
    expect(result.errors?.key).toBeUndefined();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('rejects out-of-range capo_fret and tempo', async () => {
    const formData = buildFormData({
      id: SONG_ID,
      title: 'Range Test',
      author: 'Anon',
      level: 'beginner',
      key: 'D',
      capo_fret: '25',
      tempo: '400',
    });

    const result = await updateSongAction(emptyState, formData);

    expect(result.errors?.capo_fret).toBeDefined();
    expect(result.errors?.tempo).toBeDefined();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('returns a form-level error and logs when the update fails', async () => {
    mockUpdateResult = { error: { message: 'permission denied', code: '42501' } };
    const formData = buildFormData({
      id: SONG_ID,
      title: 'Blocked',
      author: 'Anon',
      level: 'beginner',
      key: 'E',
    });

    const result = await updateSongAction(emptyState, formData);

    expect(result.errors?._form).toBe('save_failed');
    expect(mockLoggerError).toHaveBeenCalledWith('[song-edit] update error', {
      error: 'permission denied',
      code: '42501',
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });
  it('keeps a draft a draft when the form says so, and publishes it otherwise', async () => {
    const fields = { id: SONG_ID, title: 'Song', author: 'Author', level: 'beginner', key: 'Am' };

    await updateSongAction(emptyState, buildFormData({ ...fields, is_draft: 'true' }));
    await updateSongAction(emptyState, buildFormData({ ...fields, is_draft: 'false' }));

    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ is_draft: true });
    expect(mockUpdate.mock.calls[1][0]).toMatchObject({ is_draft: false });
  });

  it('reports a failed save when no row was updated (binned or unknown song)', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(TEACHER);
    mockUpdateResult = { data: [], error: null };

    const result = await updateSongAction(
      emptyState,
      buildFormData({ id: SONG_ID, title: 'Song', author: 'Author', level: 'beginner', key: 'Am' })
    );

    expect(result).toEqual({ errors: { _form: 'save_failed' } });
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});
