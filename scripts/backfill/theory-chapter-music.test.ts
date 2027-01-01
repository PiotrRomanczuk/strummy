/**
 * The music in the theory chapters kept in the repo. A block that parses can
 * still be wrong: a board whose scale the explorer does not know quietly shows
 * A minor pentatonic, and a mistyped shape teaches another chord.
 */

import { parseStateFromSearch, type FretState } from '@/components/fretboard/fretboard.helpers';
import { DEFAULT_VIEW, parseViewFromSearch } from '@/components/fretboard/fretboard-view.helpers';
import { chapterBlock } from '@/components/theory/reader/blocks/chapter-blocks.helpers';
import { CHORD_DEFINITIONS } from '@/lib/music-theory/chords';
import { NOTE_TO_SEMITONE } from '@/lib/music-theory/chromatic';
import { STANDARD_TUNING_MIDI } from '@/lib/music-theory/positions';

import { LESSON_COURSES } from './2026-12-theory-lesson-courses';
import { NOTEBOOK_COURSE } from './2026-12-theory-notebook-course';
import { SCALES_COURSE } from './2026-12-theory-scales-course';
import { readChapters } from './theory-course-import';

const blocks = (language: string) =>
  [...LESSON_COURSES, SCALES_COURSE, NOTEBOOK_COURSE].flatMap((course) =>
    readChapters(course.dir).flatMap((chapter) =>
      [
        ...chapter.content.matchAll(new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)^\`\`\`$`, 'gm')),
      ].map(([, text]) => ({ where: `${course.title} / ${chapter.title}`, text: text.trim() }))
    )
  );

/** Two different fallbacks: a value the board does not know follows the fallback, a real one does not. */
const FALLBACKS: FretState[] = [
  { key: 'C', mode: 'scale', scaleKey: 'major', chordKey: 'major', caged: 'none', style: 'mono' },
  { key: 'E', mode: 'chord', scaleKey: 'blues', chordKey: 'power', caged: 'all', style: 'studio' },
];

const CARRIED: Record<string, keyof FretState> = {
  key: 'key',
  mode: 'mode',
  scale: 'scaleKey',
  chord: 'chordKey',
  caged: 'caged',
  style: 'style',
};

describe('boards in the chapters', () => {
  const boards = blocks('fretboard');

  it.each(boards.map(({ where, text }) => [where, text]))('%s: %s', (_, query) => {
    const [a, b] = FALLBACKS.map((fallback) => parseStateFromSearch(query, fallback));
    const switches = new URLSearchParams(query);
    for (const [param, field] of Object.entries(CARRIED)) {
      if (!switches.has(param)) continue;
      expect([param, a[field]]).toEqual([param, b[field]]);
      switches.delete(param);
    }
    // What is left are the display switches, and each one does something.
    const view = parseViewFromSearch(query);
    const changed = Object.entries(view).filter(
      ([name, value]) => value !== DEFAULT_VIEW[name as keyof typeof DEFAULT_VIEW]
    );
    expect(changed).toHaveLength([...switches.keys()].length);
  });

  it('are there at all', () => expect(boards.length).toBeGreaterThan(20));
});

describe('chord shapes in the chapters', () => {
  const NAME = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/;
  const shapes = blocks('chord').flatMap(({ where, text }) => {
    const block = chapterBlock('chord', text);
    if (block?.kind !== 'chord') throw new Error(`unreadable chord block in ${where}`);
    return block.voicings.map(({ name, frets }) => [name, frets, where] as const);
  });

  it.each(shapes)('%s %j plays what it is named', (name, frets) => {
    const [, root, suffix, bass = root] = name.match(NAME) ?? [];
    const quality = Object.values(CHORD_DEFINITIONS).find((chord) => chord.suffix === suffix);
    if (!quality) throw new Error(`no such chord quality: ${name}`);

    const played = frets.flatMap((fret, string) =>
      fret === null ? [] : [(STANDARD_TUNING_MIDI[string] + fret) % 12]
    );
    const tones = quality.intervals.map((interval) => (NOTE_TO_SEMITONE[root] + interval) % 12);
    expect(played.filter((pitch) => !tones.includes(pitch))).toEqual([]);
    expect(tones.filter((tone, i) => quality.intervals[i] !== 7 && !played.includes(tone))).toEqual(
      []
    );
    expect(played[0]).toBe(NOTE_TO_SEMITONE[bass]);
  });

  it('are there at all', () => expect(shapes.length).toBeGreaterThan(20));
});
