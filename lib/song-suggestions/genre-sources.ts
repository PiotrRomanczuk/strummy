/**
 * Genre proposals from data Strummy already has, no model asked (#2423): the category of the artist's other songs in
 * the catalog, then the artist's genres on Deezer (song2logic `scan/artist-genres-deezer.json`, 1135 artists). Each
 * proposal waits for an admin like the AI ones (SNG-15); nothing is written to `songs` here.
 */

import { type CanonicalGenre, suggestCanonicalGenre } from '@/lib/data-quality/song-genres';

import {
  artistKey,
  leadArtistKey,
  looksPolish,
  polishArtists,
  type GenreSong,
} from './genre-sources.artists';

export { artistKey, looksPolish, polishArtists, type GenreSong };

/** Deezer genres with a canonical match. The rest (Rap/Hip Hop, R&B, Electro, film music, …) give no proposal. */
const DEEZER_TO_CANONICAL: Record<string, CanonicalGenre> = {
  pop: 'Pop',
  'international pop': 'Pop',
  'indie pop': 'Pop',
  rock: 'Rock',
  'indie rock/rock pop': 'Rock',
  alternative: 'Alternative',
  'indie rock': 'Indie',
  'hard rock': 'Hard Rock',
  metal: 'Metal',
  blues: 'Blues',
  folk: 'Folk',
  'indie pop/folk': 'Folk',
  reggae: 'Reggae',
  'soul & funk': 'Soul',
  'contemporary soul': 'Soul',
  jazz: 'Jazz',
  'instrumental jazz': 'Jazz',
};

/** Strummy files Polish artists under their own genres; Deezer does not tell the country. */
const POLISH_VARIANT: Partial<Record<CanonicalGenre, CanonicalGenre>> = {
  Pop: 'Polish Pop',
  Rock: 'Polish Rock',
};

/** Below `CONFIDENT` (fields.ts), so "accept all confident" never takes a guess. */
const UNSURE = 0.6;
const SURE = 0.85;
const SAME_ARTIST = 0.9;

export interface GenreProposal {
  value: CanonicalGenre;
  confidence: number;
  reason: string;
  source: 'catalog:same-artist' | 'deezer:artist-genres';
}

/** The canonical categories of the artist's catalog songs (known aliases read as their genre), by artist key. */
export function catalogGenres(songs: GenreSong[]): Map<string, Map<CanonicalGenre, number>> {
  const byArtist = new Map<string, Map<CanonicalGenre, number>>();
  for (const song of songs) {
    const category = suggestCanonicalGenre(song.category ?? '');
    const key = artistKey(song.author);
    if (!key || !category) continue;
    const counts = byArtist.get(key) ?? new Map<CanonicalGenre, number>();
    counts.set(category, (counts.get(category) ?? 0) + 1);
    byArtist.set(key, counts);
  }
  return byArtist;
}

function fromCatalog(counts: Map<CanonicalGenre, number> | undefined): GenreProposal | null {
  if (!counts || counts.size === 0) return null;
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const listed = ranked.map(([genre, n]) => `${genre} (${n})`).join(', ');
  return {
    value: ranked[0][0],
    confidence: ranked.length === 1 ? SAME_ARTIST : UNSURE,
    reason: `Inne utwory wykonawcy w katalogu: ${listed}`,
    source: 'catalog:same-artist',
  };
}

function fromDeezer(genres: string[] | undefined, polish: boolean | null): GenreProposal | null {
  const mapped = [
    ...new Set((genres ?? []).map((g) => DEEZER_TO_CANONICAL[g.trim().toLowerCase()])),
  ].filter((g): g is CanonicalGenre => !!g);
  if (mapped.length === 0) return null;
  const base = mapped[0];
  const variant = POLISH_VARIANT[base];
  const value = variant && polish ? variant : base;
  const unsureCountry = !!variant && polish === null;
  const notes = [
    `Deezer (wykonawca): ${(genres ?? []).join(', ')}`,
    variant && polish ? 'polskie znaki w tytule lub tekście' : null,
    unsureCountry ? `jeśli to polski wykonawca: ${variant}` : null,
  ].filter(Boolean);
  return {
    value,
    confidence: mapped.length > 1 || unsureCountry ? UNSURE : SURE,
    reason: notes.join(' · '),
    source: 'deezer:artist-genres',
  };
}

/** A proposal for a song without a category, or null. The catalog wins over Deezer: it is Strummy's own spelling. */
export function proposeGenre(song: GenreSong, context: GenreContext): GenreProposal | null {
  if ((song.category ?? '').trim()) return null;
  const keys = [...new Set([artistKey(song.author), leadArtistKey(song.author)])].filter(Boolean);
  for (const key of keys) {
    const own = fromCatalog(context.catalog.get(key));
    if (own) return own;
  }
  const own = looksPolish(song);
  const known = keys.map((key) => context.polish.get(key)).filter((v) => v !== undefined);
  const artist = known.includes(true) ? true : known.length > 0 ? false : null;
  const polish = own === true ? true : (artist ?? own);
  for (const key of keys) {
    const proposal = fromDeezer(context.deezer.get(key), polish);
    if (proposal) return proposal;
  }
  return null;
}

export interface GenreContext {
  catalog: Map<string, Map<CanonicalGenre, number>>;
  deezer: Map<string, string[]>;
  polish: Map<string, boolean>;
}

/** Everything `proposeGenre` reads, from the whole catalog and Deezer's file (artist → genres). */
export const genreContext = (songs: GenreSong[], file: Record<string, string[]>): GenreContext => ({
  catalog: catalogGenres(songs),
  deezer: deezerIndex(file),
  polish: polishArtists(songs),
});

/** Deezer's file (artist → genres) keyed like `artistKey`. */
export const deezerIndex = (file: Record<string, string[]>): Map<string, string[]> =>
  new Map(Object.entries(file).map(([artist, genres]) => [artistKey(artist), genres]));
