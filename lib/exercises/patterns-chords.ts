import { getVoicingById, type ChordVoicing } from '@/lib/music-theory/chord-voicings';
import { ONE_PER_CLICK } from './exercise-notes.constants';
import type { Bar, ExerciseDraft, TabNote } from './exercise.types';
import { noteSlug } from './fretboard.helpers';

const CHORDS = ['Em', 'Am', 'C', 'G', 'D'] as const;
const G_STRING = 3;
const B_STRING = 4;
const HIGH_E_STRING = 5;
const TREBLE_PATTERN = [G_STRING, B_STRING, HIGH_E_STRING, B_STRING, G_STRING] as const;

function openVoicing(chord: string): ChordVoicing {
  const voicing = getVoicingById(`${chord}-open`);
  if (!voicing) throw new Error(`No open voicing for ${chord}`);
  return voicing;
}

/** The bass note of the open shape, then strings 3-2-1-2-3. */
function arpeggioBar(voicing: ChordVoicing): Bar {
  const at = (string: number): TabNote => {
    const fret = voicing.frets[string];
    if (fret === null) throw new Error(`Muted string ${string} in ${voicing.name}`);
    return { string, fret };
  };
  const bass = voicing.frets.findIndex((fret) => fret !== null);
  return [bass, ...TREBLE_PATTERN].map(at);
}

function chordDraft(chord: string): ExerciseDraft {
  const voicing = openVoicing(chord);
  const bar = arpeggioBar(voicing);
  const quality = voicing.chordKey === 'minor' ? 'm' : '';
  return {
    key: `arpeggio-pattern-${noteSlug(voicing.root)}${quality}-bass-32123`,
    title: `Rozkład akordu ${chord}: bas i struny 3-2-1-2-3`,
    topic: 'chords_rhythm',
    level: 'beginner',
    tempo: 80,
    notes: `Trzymaj cały chwyt i pozwól strunom wybrzmiewać. Bas graj kostką w dół. ${ONE_PER_CLICK}`,
    chords: chord,
    bars: [bar, bar],
  };
}

export function chordDrafts(): ExerciseDraft[] {
  return CHORDS.map(chordDraft);
}
