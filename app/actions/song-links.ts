'use server';

import { revalidatePath } from 'next/cache';

import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import {
  NO_RECORDING_CATEGORIES,
  SongLinkPageSchema,
  SongLinkUndoSchema,
  SongNoRecordingSchema,
  SongYoutubeLinkSchema,
  type NoRecordingKind,
  type SongLinkPage,
  type SongLinkUndo,
} from '@/schemas/SongLinkSchema';

export interface SongMissingLink {
  id: string;
  title: string;
  author: string | null;
  category: string | null;
  duration_ms: number | null;
  spotify_link_url: string | null;
}

export interface SongLinkResult {
  success: boolean;
  /** A `Songs` message key, so the row can show it in the viewer's language. */
  error?: 'invalidYoutubeLink' | 'linkNotAllowed' | 'linkSaveFailed';
  /** On success: pass it to `undoSongLinkChange` to put the song back as it was. */
  undo?: SongLinkUndo;
}

export interface SongsMissingLinkResult {
  songs: SongMissingLink[];
  /** All songs in the queue, not only this page. */
  total: number;
  error?: string;
}

const QUEUE_PATH = '/dashboard/songs/links';
const NO_RECORDING_LIST = `(${Object.values(NO_RECORDING_CATEGORIES).join(',')})`;

/**
 * Songs with no YouTube link that are expected to have one (exercises and
 * "other" entries are left out), one page at a time, by title.
 */
export async function getSongsMissingLink(page?: SongLinkPage): Promise<SongsMissingLinkResult> {
  const { isAdmin, isTeacher, profileId } = await getUserWithRolesSSR();
  if (!isAdmin && (!isTeacher || !profileId)) return { songs: [], total: 0, error: 'Not allowed' };
  const paging = SongLinkPageSchema.safeParse(page);
  if (!paging.success) return { songs: [], total: 0, error: 'Invalid page' };
  const { limit, offset } = paging.data;

  const supabase = await createClient();
  let query = supabase
    .from('songs')
    .select('id, title, author, category, duration_ms, spotify_link_url', { count: 'exact' })
    .is('deleted_at', null)
    .or('youtube_url.is.null,youtube_url.eq.')
    .or(`category.is.null,category.not.in.${NO_RECORDING_LIST}`);
  // A teacher can fix only the songs they added; the rest would be a list of refusals.
  if (!isAdmin && profileId) query = query.eq('created_by', profileId);
  const { data, count, error } = await query
    .order('title', { ascending: true })
    .order('id', { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) {
    logger.error('[getSongsMissingLink] Error:', error);
    return { songs: [], total: 0, error: 'Failed to load songs' };
  }
  return { songs: data, total: count ?? data.length };
}

type Change = { field: 'youtube_url' | 'category'; value: string | null; expected?: string };

/** Write one field of a song as a staff member; returns what the field held before. */
async function updateSong(songId: string, change: Change) {
  const { user, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard || !user || (!isAdmin && !isTeacher))
    return { success: false, error: 'linkNotAllowed' } as const;

  const supabase = await createClient();
  const before = await supabase
    .from('songs')
    .select('youtube_url, category')
    .eq('id', songId)
    .maybeSingle();
  const previous = before.data?.[change.field] ?? null;
  const isChangedSince = change.expected !== undefined && previous !== change.expected;
  if (before.error || !before.data || isChangedSince) {
    logger.error('[song-links] Song not writable', { songId, error: before.error });
    return { success: false, error: 'linkSaveFailed' } as const;
  }
  let update = supabase
    .from('songs')
    .update({ [change.field]: change.value })
    .eq('id', songId);
  // An undo writes only over its own value, also if someone edits the song in between.
  if (change.expected !== undefined) update = update.eq(change.field, change.expected);
  const { data, error } = await update.select('id');
  if (error || data.length === 0) {
    logger.error('[song-links] Update failed', { songId, error });
    return { success: false, error: 'linkSaveFailed' } as const;
  }
  revalidatePath(QUEUE_PATH);
  revalidatePath('/dashboard/songs');
  return { success: true, previous } as const;
}

/** Attach the recording to the song. */
export async function saveSongYoutubeLink(songId: string, url: string): Promise<SongLinkResult> {
  const parsed = SongYoutubeLinkSchema.safeParse({ songId, url });
  if (!parsed.success) return { success: false, error: 'invalidYoutubeLink' };
  const { songId: id, url: link } = parsed.data;
  const result = await updateSong(id, { field: 'youtube_url', value: link });
  if (!result.success) return result;
  const undo = { songId: id, field: 'youtube_url', expected: link, restore: result.previous };
  return { success: true, undo } as SongLinkResult;
}

/** File the entry under "exercises" or "other": it has no recording and leaves the queue. */
export async function markSongWithoutRecording(
  songId: string,
  kind: NoRecordingKind
): Promise<SongLinkResult> {
  const parsed = SongNoRecordingSchema.safeParse({ songId, kind });
  if (!parsed.success) return { success: false, error: 'linkSaveFailed' };
  const category = NO_RECORDING_CATEGORIES[parsed.data.kind];
  const result = await updateSong(parsed.data.songId, { field: 'category', value: category });
  if (!result.success) return result;
  const undo = { songId: parsed.data.songId, field: 'category', expected: category };
  return { success: true, undo: { ...undo, restore: result.previous } } as SongLinkResult;
}

/**
 * Take back a link or a category set from the queue: the song gets its old
 * value back and returns to the queue. Refused (`linkSaveFailed`) once the
 * field holds something else than the action wrote.
 */
export async function undoSongLinkChange(undo: SongLinkUndo): Promise<SongLinkResult> {
  const parsed = SongLinkUndoSchema.safeParse(undo);
  if (!parsed.success) return { success: false, error: 'linkSaveFailed' };
  const { songId, field, expected, restore } = parsed.data;
  const result = await updateSong(songId, { field, value: restore, expected });
  return result.success ? { success: true } : result;
}
