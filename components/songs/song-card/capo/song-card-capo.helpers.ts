import type { CardCapo } from '@/schemas/SongCardSchema';

/**
 * What the student's card says about the capo (#2421). The card's chords are the recording as it sounds; the
 * analysis' capo turns them into the shapes the student plays. The song page shows the hand-entered
 * `songs.capo_fret`, so when the two differ the card says which one its shapes assume.
 */
export type StudentCapoNote =
  | {
      kind: 'analysis';
      fret: number;
      /** Sounding chords of the card and the shape each is played with, in the analysis' order. */
      chords: string[];
      shapes: string[];
      /** The song page's capo when it is set and differs from the analysis' one, else null. */
      songFret: number | null;
    }
  | { kind: 'songOnly'; songFret: number }
  | null;

const isSet = (fret: number | null | undefined): fret is number => fret != null && fret > 0;

export function studentCapoNote(
  capo: CardCapo | null,
  songFret: number | null | undefined
): StudentCapoNote {
  if (capo && capo.fret > 0) {
    const pairs = Object.entries(capo.shapes);
    return {
      kind: 'analysis',
      fret: capo.fret,
      chords: pairs.map(([chord]) => chord),
      shapes: pairs.map(([, shape]) => shape),
      songFret: isSet(songFret) && songFret !== capo.fret ? songFret : null,
    };
  }
  return isSet(songFret) ? { kind: 'songOnly', songFret } : null;
}
