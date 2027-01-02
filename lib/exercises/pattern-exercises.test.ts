import { getScaleNotes } from '@/lib/music-theory/scales';
import { ExerciseKeySchema, ExerciseTopicSchema } from '@/schemas/ExerciseTopicSchema';
import { exerciseDrafts, patternExercises } from '.';
import { midiOf, noteAtMidi } from './fretboard.helpers';
import { MAX_TAB_WIDTH, TAB_LABELS } from './tab-render';

const exercises = patternExercises();
const drafts = exerciseDrafts();
const notesOf = (draft: (typeof drafts)[number]) => draft.bars.flat();
const unique = (values: string[]) => new Set(values).size === values.length;

describe('patternExercises', () => {
  it('has at least 30 exercises with unique, valid keys and titles', () => {
    expect(exercises.length).toBeGreaterThanOrEqual(30);
    expect(unique(exercises.map((e) => e.key))).toBe(true);
    expect(unique(exercises.map((e) => e.title))).toBe(true);
    for (const { key, title, topic, tempo, notes } of exercises) {
      expect(ExerciseKeySchema.safeParse(key).success).toBe(true);
      expect(ExerciseTopicSchema.safeParse(topic).success).toBe(true);
      expect(title.length).toBeLessThanOrEqual(200);
      expect(notes).not.toBe('');
      expect(tempo).toBeGreaterThanOrEqual(60);
      expect(tempo).toBeLessThanOrEqual(100);
    }
  });

  it('is deterministic', () => {
    expect(patternExercises()).toEqual(exercises);
  });

  it.each(exercises)('$key has aligned six-line systems', ({ tab }) => {
    for (const system of tab.split('\n\n')) {
      const lines = system.split('\n');
      expect(lines.map((line) => line.slice(0, 2))).toEqual(TAB_LABELS.map((l) => `${l}|`));
      expect(new Set(lines.map((line) => line.length)).size).toBe(1);
      expect(lines[0].length).toBeLessThanOrEqual(MAX_TAB_WIDTH);
      expect(lines.every((line) => line.endsWith('|'))).toBe(true);
    }
  });

  it.each(drafts)('$key stays on strings 0-5 and frets 0-15', (draft) => {
    for (const { string, fret } of notesOf(draft)) {
      expect([0, 1, 2, 3, 4, 5]).toContain(string);
      expect(fret).toBeGreaterThanOrEqual(0);
      expect(fret).toBeLessThanOrEqual(15);
    }
  });

  // The position-shift spider moves the hand on every string, so it is checked per string.
  it.each(drafts)('$key never stretches more than 4 frets in one position', (draft) => {
    const all = notesOf(draft);
    const sections = draft.key.endsWith('position-shift')
      ? [0, 1, 2, 3, 4, 5].map((s) => all.filter((n) => n.string === s))
      : [all];
    for (const section of sections) {
      const fretted = section.map((n) => n.fret).filter((fret) => fret > 0);
      expect(Math.max(...fretted) - Math.min(...fretted)).toBeLessThanOrEqual(4);
    }
  });
});

describe('scale exercises', () => {
  const scales = drafts.filter((draft) => draft.topic === 'scales');

  it('all declare the scale they practise', () => {
    expect(scales.every((draft) => draft.scale)).toBe(true);
  });

  it.each(scales)('$key uses only notes of its scale and starts where claimed', (draft) => {
    const { root, scaleKey, startDegree } = draft.scale!;
    const scale = getScaleNotes(root, scaleKey);
    const played = notesOf(draft).map((note) => noteAtMidi(midiOf(note)));

    for (const note of played) expect(scale).toContain(note);
    // Degree 0 is the root; pentatonic boxes II-V start on their own degree.
    expect(played[0]).toBe(scale[startDegree]);
    expect(played).toContain(root);
  });
});

describe('triad and chord exercises', () => {
  const pitches = (key: string) =>
    new Set(notesOf(drafts.find((d) => d.key === key)!).map((n) => noteAtMidi(midiOf(n))));

  it.each([
    ['c', ['C', 'E', 'G']],
    ['g', ['G', 'B', 'D']],
    ['d', ['D', 'F#', 'A']],
    ['am', ['A', 'C', 'E']],
    ['em', ['E', 'G', 'B']],
    ['dm', ['D', 'F', 'A']],
  ])('triad %s plays exactly its three notes, root lowest', (chord, expected) => {
    const notes = notesOf(drafts.find((d) => d.key === `triad-arpeggio-${chord}-root-gbe`)!);
    expect(pitches(`triad-arpeggio-${chord}-root-gbe`)).toEqual(new Set(expected));
    expect(noteAtMidi(Math.min(...notes.map(midiOf)))).toBe(expected[0]);
  });

  it.each([
    ['em', ['E', 'G', 'B']],
    ['am', ['A', 'C', 'E']],
    ['c', ['C', 'E', 'G']],
    ['g', ['G', 'B', 'D']],
    ['d', ['D', 'F#', 'A']],
  ])('arpeggio pattern %s stays inside the chord, root in the bass', (chord, expected) => {
    const key = `arpeggio-pattern-${chord}-bass-32123`;
    const notes = notesOf(drafts.find((d) => d.key === key)!);
    for (const note of pitches(key)) expect(expected).toContain(note);
    expect(noteAtMidi(midiOf(notes[0]))).toBe(expected[0]);
  });

  it('names the chord of an arpeggio, so that its diagram stands beside the tab', () => {
    const named = exercises.filter(({ chords }) => chords);
    expect(named.map(({ key, chords }) => [key.split('-')[2], chords])).toEqual([
      ['em', 'Em'],
      ['am', 'Am'],
      ['c', 'C'],
      ['g', 'G'],
      ['d', 'D'],
    ]);
  });
});

describe('student notes', () => {
  const perClick = /(Jedna nuta|Dwie nuty|Trzy nuty) na jedno uderzenie metronomu\./;
  const textOf = (key: string) => exercises.find((e) => e.key === key)!.notes;

  it.each(exercises)('$key says how many notes fall on a click', ({ notes }) => {
    expect(notes).toMatch(perClick);
    expect(notes.match(/\.(\s|$)/g)!.length).toBeLessThanOrEqual(3);
  });

  it('counts triplets as three and the chord patterns as one', () => {
    expect(textOf('minor-pentatonic-a-box1-threes')).toContain('Trzy nuty');
    expect(textOf('hammer-on-pull-off-b-string-pos5')).toContain('Trzy nuty');
    expect(textOf('arpeggio-pattern-em-bass-32123')).toContain('Jedna nuta');
  });

  it('asks to damp an open string only where the triad has one', () => {
    const damping = 'pustą strunę wytłum palcem lub prawą dłonią';
    const triads = drafts.filter((d) => d.key.startsWith('triad-'));

    for (const triad of triads) {
      const hasOpen = notesOf(triad).some((note) => note.fret === 0);
      expect(triad.notes.includes(damping)).toBe(hasOpen);
    }
    expect(textOf('triad-arpeggio-am-root-gbe')).toContain(damping);
  });

  it('computes the fret span in the pentatonic titles', () => {
    const titles = exercises.filter((e) => e.key.includes('-box')).map((e) => e.title);

    expect(titles).toEqual([
      'Pentatonika a-moll, pozycja 1 (progi 5–8)',
      'Pentatonika a-moll, pozycja 2 (progi 7–10)',
      'Pentatonika a-moll, pozycja 3 (progi 9–13)',
      'Pentatonika a-moll, pozycja 4 (progi 12–15)',
      'Pentatonika a-moll, pozycja 5 (progi 2–5)',
      'Pentatonika G-dur, pozycja 1 (progi 2–5)',
      'Pentatonika a-moll, pozycja 1: sekwencja po trzy dźwięki',
    ]);
  });
});
