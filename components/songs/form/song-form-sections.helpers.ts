/**
 * The four sections of the song form, in one place. The section cards, the
 * completion list in the side preview and the phone wizard all read this list
 * and the same `counts` of `useSongFormState`, so their `x / y` can never differ.
 */
export type SongFormSectionId = 'essentials' | 'resources' | 'musical' | 'content';

export type SongFormSectionMeta = {
  id: SongFormSectionId;
  numeral: string;
  /** Key in `Songs` holding the section's name (also the phone step name). */
  titleKey: 'wizardStep1' | 'wizardStep2' | 'wizardStep3' | 'wizardStep4';
  /** How many fields the section counts. */
  total: number;
};

export const SONG_FORM_SECTIONS: readonly SongFormSectionMeta[] = [
  { id: 'essentials', numeral: 'I', titleKey: 'wizardStep1', total: 4 },
  { id: 'resources', numeral: 'II', titleKey: 'wizardStep2', total: 4 },
  { id: 'musical', numeral: 'III', titleKey: 'wizardStep3', total: 6 },
  { id: 'content', numeral: 'IV', titleKey: 'wizardStep4', total: 4 },
];

export type SongFormCounts = Record<SongFormSectionId, number>;

/** The fields each section counts, as plain values (empty string, null and [] are "not filled"). */
export type SongFormCountInput = {
  title: string;
  author: string;
  level: string;
  key: string;
  youtubeUrl: string;
  spotifyLinkUrl: string;
  ultimateGuitarLink: string;
  tiktokShortUrl: string;
  capoFret: number | null;
  tempo: number | null;
  timeSignature: number | null;
  releaseYear: number | null;
  strumming: string;
  chords: string[];
  lyrics: string;
  tabs: string;
  notes: string;
  coverImageUrl: string | null;
};

/** How many fields of each section are filled. */
export const countSongFormSections = (v: SongFormCountInput): SongFormCounts => ({
  essentials: [v.title, v.author, v.level, v.key].filter(Boolean).length,
  resources: [v.youtubeUrl, v.spotifyLinkUrl, v.ultimateGuitarLink, v.tiktokShortUrl].filter(
    Boolean
  ).length,
  musical:
    [v.capoFret, v.tempo, v.timeSignature, v.releaseYear].filter((n) => n !== null).length +
    (v.strumming ? 1 : 0) +
    (v.chords.length > 0 ? 1 : 0),
  content: [v.lyrics, v.tabs, v.notes, v.coverImageUrl].filter(Boolean).length,
});

/** `4 / 4 ✓` for a full section, `2 / 4` otherwise. */
export const formatSongFormCount = (populated: number, total: number): string =>
  `${populated} / ${total}${populated === total ? ' ✓' : ''}`;
