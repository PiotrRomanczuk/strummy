/** Who a song's artist is and whether the song or the artist is Polish (#2423, used by genre-sources.ts). */

export interface GenreSong {
  id: string;
  title: string;
  author: string | null;
  category: string | null;
  lyrics: string | null;
}

/** Without „ó”: Spanish has it too (corazón, canción), and a Spanish Pop artist must not become Polish Pop. */
const POLISH_LETTERS = /[ąćęłńśźż]/i;

/** Placeholder authors group unrelated songs, so they are no artist at all. */
const PLACEHOLDER = /^(unknown|nieznany|nieznana|brak|n\/a|none|various artists?|-+)$/;

/** Case- and spacing-blind artist name; '' for no artist or a placeholder. */
export const artistKey = (author: string | null): string => {
  const key = (author ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return PLACEHOLDER.test(key) ? '' : key;
};

/** The first artist of "A feat. B", "A & B", "A, B" or "A x B". */
export const leadArtistKey = (author: string | null): string =>
  artistKey((author ?? '').split(/\s+(?:feat\.?|ft\.?|&|x)\s+|,/i)[0]);

/** True: Polish letters in the title, artist or lyrics. False: lyrics without them. Null: nothing to tell by. */
export function looksPolish(song: Pick<GenreSong, 'title' | 'author' | 'lyrics'>): boolean | null {
  if (POLISH_LETTERS.test(`${song.title} ${song.author ?? ''} ${song.lyrics ?? ''}`)) return true;
  return song.lyrics && song.lyrics.trim().length > 0 ? false : null;
}

/**
 * Whether each artist is Polish, judged by all their catalog songs: one Polish song makes the artist Polish, lyrics
 * without Polish letters and no Polish song make them not; no lyrics at all leave it unknown (no entry).
 */
export function polishArtists(songs: GenreSong[]): Map<string, boolean> {
  const byArtist = new Map<string, boolean>();
  for (const song of songs) {
    const key = artistKey(song.author);
    const polish = looksPolish(song);
    if (!key || polish === null || byArtist.get(key) === true) continue;
    byArtist.set(key, polish);
  }
  return byArtist;
}
