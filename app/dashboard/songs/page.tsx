import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { SongsList } from '@/components/songs/SongsList';
import { KEYS } from '@/components/songs/songs-list.helpers';
import { UUIDPattern } from '@/schemas/CommonSchema';
import { SONG_LEVELS } from '@/components/shared/level-label.helpers';
import { isMainTechnique, type TechniqueKey } from '@/lib/music-theory/song-techniques';
import { isDifficultyFilter, type DifficultyFilter } from '@/lib/music-theory/song-difficulty';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getViewerRepertoireSongIds } from '@/lib/services/song-detail-queries';
import {
  getSongsForList,
  type SongListLevel,
  type SongsListFilters,
  type SongsListSort,
} from '@/lib/services/songs-list-queries';
import { themeFontClass } from '@/components/shared/fonts.constants';

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const LEVELS = new Set<SongListLevel>(SONG_LEVELS);
const SORTS = new Set<SongsListSort>([
  'newest',
  'oldest',
  'title',
  'title_desc',
  'author_asc',
  'author_desc',
  'level_asc',
  'level_desc',
  'key_asc',
  'key_desc',
]);

const pickString = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const parseLevel = (value: string | string[] | undefined): SongListLevel | undefined => {
  const raw = pickString(value)?.toLowerCase();
  return raw && LEVELS.has(raw as SongListLevel) ? (raw as SongListLevel) : undefined;
};

const parseSort = (value: string | string[] | undefined): SongsListSort => {
  const raw = pickString(value)?.toLowerCase();
  return raw && SORTS.has(raw as SongsListSort) ? (raw as SongsListSort) : 'newest';
};

/** A key the database does not know is an error there, so it stops here like any other bad value. */
const parseKey = (value: string | string[] | undefined): string | undefined => {
  const raw = pickString(value)?.trim();
  return KEYS.find((key) => key === raw);
};

const parseTechnique = (value: string | string[] | undefined): TechniqueKey | undefined => {
  const raw = pickString(value);
  return raw && isMainTechnique(raw) ? raw : undefined;
};

const parseDifficulty = (value: string | string[] | undefined): DifficultyFilter | undefined => {
  const raw = pickString(value);
  return raw && isDifficultyFilter(raw) ? raw : undefined;
};

const parsePage = (value: string | string[] | undefined): number => {
  const raw = Number(pickString(value));
  return Number.isInteger(raw) && raw > 0 ? raw : 1;
};

export default async function SongsPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/songs');
  }

  const params = await searchParams;
  const filters: SongsListFilters = {
    level: parseLevel(params.level),
    key: parseKey(params.key),
    author: pickString(params.author)?.trim() || undefined,
    category: pickString(params.category)?.trim() || undefined,
    technique: parseTechnique(params.technique),
    difficulty: parseDifficulty(params.difficulty),
    search: pickString(params.search)?.trim() || undefined,
    sort: parseSort(params.sort),
    page: parsePage(params.page),
  };
  // The list had a slide-in panel at `?selected=<id>` until 2026-12-16; old
  // links open the song page it previewed.
  const selected = pickString(params.selected)?.trim();
  if (selected && UUIDPattern.safeParse(selected).success) redirect(`/dashboard/songs/${selected}`);

  const result = await getSongsForList(user, { isAdmin, isTeacher, isStudent }, filters);

  // One query for the whole page rather than one per row; skipped entirely for
  // staff, who get no per-row pick control.
  const repertoireSongIds = isStudent ? await getViewerRepertoireSongIds(profileId) : undefined;

  return (
    <div className={themeFontClass}>
      <SongsList
        {...result}
        canCreate={isTeacher || isAdmin}
        filters={filters}
        canPickToLearn={isStudent}
        repertoireSongIds={repertoireSongIds}
      />
    </div>
  );
}
