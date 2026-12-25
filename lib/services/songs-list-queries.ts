import { createClient } from '@/lib/supabase/server';
import { applySongFilters, getSongsHandler, type SongQueryParams } from '@/app/api/song/handlers';
import type { Song } from '@/components/songs/types';
import { fetchAllRows } from '@/lib/services/fetch-all-rows';
import { getSongIdsWithTechnique } from '@/lib/services/song-techniques-queries';
import { getSongIdsByDifficulty } from '@/lib/services/song-difficulty-queries';
import type { TechniqueKey } from '@/lib/music-theory/song-techniques';
import type { DifficultyFilter } from '@/lib/music-theory/song-difficulty';
import { SONG_LEVELS, type SongLevel } from '@/components/shared/level-label.helpers';

export type SongListLevel = SongLevel;

/** Page size for the songs list. */
export const SONGS_PAGE_SIZE = 50;

/**
 * `newest`/`oldest`/`title` are the existing sort-pill values (kept exactly
 * as-is so old bookmarked/shared URLs keep working). The `_asc`/`_desc` pairs
 * back the sortable table column headers added alongside the pills.
 */
export type SongsListSort =
  | 'newest'
  | 'oldest'
  | 'title'
  | 'title_desc'
  | 'author_asc'
  | 'author_desc'
  | 'level_asc'
  | 'level_desc'
  | 'key_asc'
  | 'key_desc';

export type SongsListFilters = {
  level?: SongListLevel;
  key?: string;
  author?: string;
  search?: string;
  category?: string;
  /** Only songs that have this technique (rule in `lib/music-theory/song-techniques.ts`). */
  technique?: TechniqueKey;
  /** Only songs whose recording passes this rule (`lib/music-theory/song-difficulty.ts`); unanalysed songs drop out. */
  difficulty?: DifficultyFilter;
  sort: SongsListSort;
  page: number;
};

export type SongsBreakdown = Record<SongListLevel | 'unset', number>;
export type CategoryBreakdown = { category: string; count: number }[];

export type SongsListResult = {
  songs: Song[];
  total: number;
  page: number;
  totalPages: number;
  breakdown: SongsBreakdown;
  categories: CategoryBreakdown;
  /** Songs the other filters leave in all categories together, songs without one included: the "All" tab. */
  allCategoriesTotal: number;
};

const LEVELS: readonly SongListLevel[] = SONG_LEVELS;

function resolveSort(sort: SongsListSort): Pick<SongQueryParams, 'sortBy' | 'sortOrder'> {
  const map: Record<SongsListSort, Pick<SongQueryParams, 'sortBy' | 'sortOrder'>> = {
    newest: { sortBy: 'created_at', sortOrder: 'desc' },
    oldest: { sortBy: 'created_at', sortOrder: 'asc' },
    title: { sortBy: 'title', sortOrder: 'asc' },
    title_desc: { sortBy: 'title', sortOrder: 'desc' },
    author_asc: { sortBy: 'author', sortOrder: 'asc' },
    author_desc: { sortBy: 'author', sortOrder: 'desc' },
    level_asc: { sortBy: 'level', sortOrder: 'asc' },
    level_desc: { sortBy: 'level', sortOrder: 'desc' },
    key_asc: { sortBy: 'key', sortOrder: 'asc' },
    key_desc: { sortBy: 'key', sortOrder: 'desc' },
  };
  return map[sort];
}

type SupabaseLike = Awaited<ReturnType<typeof createClient>>;

const pagesOf = (total: number) => Math.max(1, Math.ceil(total / SONGS_PAGE_SIZE));

/** Re-exported for the unit test of the multi-page loop — see the test's rationale. */
export { fetchAllRows };

/** One column of every song the filters leave, for counting. Runs under the same RLS-scoped client as the list. */
const loadColumn = <T>(
  supabase: SupabaseLike,
  column: 'level' | 'category',
  filters: Omit<SongQueryParams, 'page' | 'limit'>
): Promise<T[]> =>
  fetchAllRows<T>(
    (from, to) =>
      applySongFilters(supabase.from('songs').select(column).is('deleted_at', null), filters)
        .order('id')
        .range(from, to),
    'songs breakdown query failed'
  );

/**
 * Level counts for the filter chips. Respects every filter but the active
 * `level` (so the user can see how many rows each level holds before switching).
 */
async function loadBreakdown(
  supabase: SupabaseLike,
  params: SongQueryParams
): Promise<SongsBreakdown> {
  const data = await loadColumn<{ level: string | null }>(supabase, 'level', {
    ...params,
    level: undefined,
  });

  // Every level must have a bucket — a missing one would silently land in
  // `unset` and make the level look empty in the filter counts.
  const breakdown = {
    ...Object.fromEntries(LEVELS.map((l) => [l, 0])),
    unset: 0,
  } as SongsBreakdown;
  for (const row of data) {
    const lvl = row.level as SongListLevel | null;
    if (lvl && LEVELS.includes(lvl)) breakdown[lvl] += 1;
    else breakdown.unset += 1;
  }
  return breakdown;
}

/**
 * Distinct categories present in the catalog, with counts — backs the genre
 * tab strip. Respects every filter except `category` itself, same reasoning
 * as `loadBreakdown`. Categories are free text (no enum), so this is a real
 * query rather than a fixed list.
 */
async function loadCategoryBreakdown(
  supabase: SupabaseLike,
  params: SongQueryParams
): Promise<Pick<SongsListResult, 'categories' | 'allCategoriesTotal'>> {
  const data = await loadColumn<{ category: string | null }>(supabase, 'category', {
    ...params,
    category: undefined,
  });

  const counts = new Map<string, number>();
  for (const row of data) {
    const category = row.category?.trim();
    if (!category) continue;
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const categories = [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);
  return { categories, allCategoriesTotal: data.length };
}

/**
 * Song ids the technique and difficulty filters allow — their intersection when both are set, undefined when
 * neither is (no id restriction).
 */
async function resolveFilterIds(
  supabase: SupabaseLike,
  filters: SongsListFilters
): Promise<string[] | undefined> {
  const [byTechnique, byDifficulty] = await Promise.all([
    filters.technique ? getSongIdsWithTechnique(supabase, filters.technique) : undefined,
    filters.difficulty ? getSongIdsByDifficulty(supabase, filters.difficulty) : undefined,
  ]);
  if (!byTechnique) return byDifficulty;
  if (!byDifficulty) return byTechnique;
  const allowed = new Set(byDifficulty);
  return byTechnique.filter((id) => allowed.has(id));
}

/**
 * List songs for the list page.
 *
 * Reads through an RLS-respecting client (`createClient`) so the database —
 * not app code — scopes the result: `songs_select_active` (ADR-0001) lets any
 * authenticated user, including students, read every non-deleted row — this
 * is a shared, teacher-curated catalog, not a per-student view. A student's
 * own songs live on `student_repertoire` instead. The old restrictive
 * `songs_select_policy` this comment used to describe was dropped in the
 * July 2026 rebuild. We do NOT re-filter by role here.
 *
 * Errors are surfaced (thrown → caught by the route error boundary), never
 * swallowed into an empty list.
 */
export async function getSongsForList(
  user: { id: string },
  roles: { isAdmin: boolean; isTeacher: boolean; isStudent: boolean },
  filters: SongsListFilters
): Promise<SongsListResult> {
  const supabase = await createClient();
  const profile = { isAdmin: roles.isAdmin, isTeacher: roles.isTeacher };

  const ids = await resolveFilterIds(supabase, filters);

  const params = {
    ...resolveSort(filters.sort),
    level: filters.level,
    key: filters.key,
    author: filters.author,
    category: filters.category,
    ids,
    search: filters.search?.trim() || undefined,
    page: Math.max(1, filters.page || 1),
    limit: SONGS_PAGE_SIZE,
  };

  const [requested, breakdown, byCategory] = await Promise.all([
    getSongsHandler(supabase, user, profile, params),
    loadBreakdown(supabase, params),
    loadCategoryBreakdown(supabase, params),
  ]);

  // Past the end (an old link, or the last song of the last page was deleted) PostgREST answers with an error or
  // with nothing: show the last page there is.
  const isMissing = 'error' in requested || requested.songs.length === 0;
  const matching = filters.level
    ? breakdown[filters.level]
    : Object.values(breakdown).reduce((sum, count) => sum + count, 0);
  const page = isMissing ? Math.min(params.page, pagesOf(matching)) : params.page;
  const result =
    page === params.page
      ? requested
      : await getSongsHandler(supabase, user, profile, { ...params, page });

  if ('error' in result) {
    throw new Error(`songs list query failed: ${result.error}`);
  }

  const total = result.count ?? result.songs.length;
  return { songs: result.songs, total, page, totalPages: pagesOf(total), breakdown, ...byCategory };
}
