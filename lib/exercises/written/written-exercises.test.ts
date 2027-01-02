import { voicingForChord } from '@/lib/music-theory/chord-voicing-lookup';
import { STANDARD_TUNING_MIDI } from '@/lib/music-theory/positions';
import { ExerciseKeySchema, ExerciseTopicSchema } from '@/schemas/ExerciseTopicSchema';
import { patternExercises } from '..';
import { TAB_LABELS } from '../tab-render';
import { writtenExercises } from '.';

/** Characters that fit into a homework step on a 375 px phone without a sideways scroll. */
const PHONE_WIDTH = 34;

/** Low E to high e, as a guitarist writes a shape down. Typed by hand, not taken from the app. */
const SHAPES: Record<string, string> = {
  C: 'x32010',
  D: 'xx0232',
  Dm: 'xx0231',
  E: '022100',
  Em: '022000',
  F: '133211',
  Fmaj7: 'xx3210',
  G: '320003',
  A: 'x02220',
  Am: 'x02210',
  E5: '022xxx',
  F5: '133xxx',
  G5: '355xxx',
};
/** The F before the barre: the index finger on the two thinnest strings. The app's diagram is the barre. */
const SMALL_F = 'xx3211';

/** One moment of a system: the column it stands in and what is played, low E first, `x` = not played. */
type Moment = { at: number; frets: string };
type Row = { at: number; text: string }[];
type System = { heading: string; lines: string[]; rows: Row[]; moments: Moment[] };

const isPlayed = ({ frets }: Moment): boolean => frets !== 'xxxxxx';
const pitches = ({ frets }: Moment): number[] =>
  [...frets].flatMap((fret, string) =>
    fret === 'x' ? [] : [STANDARD_TUNING_MIDI[string] + Number(fret)]
  );

function readSystem(text: string): System {
  const [heading, ...rest] = text.split('\n');
  const lines = rest.slice(0, 6);
  const moments: Moment[] = [];
  // "e|-0---2-|": a label, a bar line, a dash, then a fret (or a rest) and a dash for every moment.
  for (let at = 3; at < lines[0].length; at += 2) {
    if (lines[0][at - 1] === '|' || lines[0][at] === '|') continue;
    const column = lines.map((line) => (line[at] === '-' ? 'x' : line[at]));
    moments.push({ at, frets: column.reverse().join('') });
  }
  const rows = rest
    .slice(6)
    .map((row) => [...row.matchAll(/\S+/g)].map((m) => ({ at: m.index, text: m[0] })));
  return { heading, lines, rows, moments };
}

const systemsOf = (key: string): System[] => {
  const found = writtenExercises.find((exercise) => exercise.key.startsWith(key));
  if (!found) throw new Error(`No written exercise starts with "${key}"`);
  return found.tab.split('\n\n').map(readSystem);
};
const names = (system: System): Row => system.rows[0];
const nameAt = (system: System, at: number): string =>
  names(system).findLast((token) => token.at <= at)?.text ?? '';
const textAt = (system: System, at: number, pattern: RegExp): string | undefined =>
  system.rows.flat().find((token) => token.at === at && pattern.test(token.text))?.text;

describe('the exercises written by hand', () => {
  it('have valid keys and topics, and repeat no key or title of the repo', () => {
    expect(writtenExercises).toHaveLength(7);
    for (const { key, topic, level, title, tempo } of writtenExercises) {
      expect(ExerciseKeySchema.safeParse(key).success).toBe(true);
      expect(ExerciseTopicSchema.safeParse(topic).success).toBe(true);
      expect(level).toBe('beginner');
      expect(title.length).toBeLessThanOrEqual(60);
      // A tempo to start with, not one to reach.
      if (tempo !== null) expect([60, 70]).toContain(tempo);
    }
    const all = [...writtenExercises, ...patternExercises()];
    expect(new Set(all.map(({ key }) => key)).size).toBe(all.length);
    expect(new Set(all.map(({ title }) => title)).size).toBe(all.length);
  });

  it.each(writtenExercises)(
    '$key: a hint of a few lines, the last one says when it is done',
    ({ notes, tab }) => {
      const lines = notes.split('\n');
      expect(lines.length).toBeGreaterThanOrEqual(3);
      expect(lines.length).toBeLessThanOrEqual(5);
      for (const line of lines) expect(line).toMatch(/^[A-ZŁŚŻ].{20,230}\.$/);
      expect(lines.at(-1)).toMatch(/^Gotowe, gdy /);
      // No shouting, and no form that fits only a man or only a woman.
      expect(notes).not.toMatch(/!| {2}|[łl][ea]ś(?!\p{L})/u);

      const steps = [...tab.matchAll(/\[Krok (\d)/g)].map(([, step]) => step);
      for (const [, step] of notes.matchAll(/[Kk]rok(?:u|i)? (\d)/g)) expect(steps).toContain(step);
    }
  );

  it.each(writtenExercises)('$key: a tab that lines up and fits a phone', ({ tab }) => {
    expect(tab).toBe(tab.trim());
    for (const text of tab.split('\n\n')) {
      const { heading, lines, rows, moments } = readSystem(text);
      // Printed in capitals, where "Em" would read as "EM".
      expect(heading).toMatch(/^\[Krok \d\. [^\]]+\]$/);
      expect(heading).not.toMatch(/\b[A-G][#b]?(m|maj7|5|7)\b/);
      // "1 strunie" reads as "string 1" just as well as "one string".
      expect(heading).not.toMatch(/\d strun/);

      expect(lines.map((line) => line.slice(0, 2))).toEqual(TAB_LABELS.map((label) => `${label}|`));
      for (const line of lines) expect(line).toMatch(/^[eBGDAE]\|(-([\d-]-)+\|)+$/);
      const bars = lines.map((line) => [...line.matchAll(/\|/g)].map(({ index }) => index));
      expect(new Set(bars.map(String)).size).toBe(1);
      for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(PHONE_WIDTH);

      const columns = moments.map(({ at }) => at);
      for (const token of rows.flat()) expect(columns).toContain(token.at);
    }
  });

  it.each(writtenExercises)('$key: with a tempo every bar is counted to four', ({ tab, tempo }) => {
    for (const { lines, rows } of tab.split('\n\n').map(readSystem)) {
      const bars = lines[0].split('|').length - 2;
      const counts = rows.map((row) => row.map(({ text }) => text).join(' '));
      const inQuarters = Array(bars).fill('1 2 3 4').join(' ');
      const inEighths = Array(bars).fill('1 i 2 i 3 i 4 i').join(' ');
      const isCounted = counts.some((count) => count === inQuarters || count === inEighths);
      expect(isCounted).toBe(tempo !== null);
    }
  });

  it.each(writtenExercises.filter(({ chords }) => chords))(
    '$key: every strum is the shape of the chord named under it',
    ({ key, tab, chords }) => {
      const used = new Set<string>();
      // A step that prints no names is there to be guessed; what it plays is checked below.
      const named = tab
        .split('\n\n')
        .map(readSystem)
        .filter(({ rows }) => rows.length > 0);
      for (const system of named) {
        for (const { at, frets } of system.moments.filter(isPlayed)) {
          const name = nameAt(system, at);
          used.add(name);
          const isSmall = name === 'F' && !system.heading.includes('sześć strun');
          const shape = isSmall ? SMALL_F : SHAPES[name];
          const isUp = textAt(system, at, /^i$/) !== undefined;
          const played = [...frets].filter((fret) => fret !== 'x').length;
          // One note of the chord, the three thin strings on the way up, or the whole shape.
          const expected =
            played === 1 && system.heading.includes('Jedna struna')
              ? [...shape].map((fret, i) => (frets[i] === 'x' ? 'x' : fret)).join('')
              : isUp
                ? `xxx${shape.slice(3)}`
                : shape;
          expect({ key, heading: system.heading, name, at, frets }).toEqual({
            key,
            heading: system.heading,
            name,
            at,
            frets: expected,
          });
        }
      }
      expect([...used].sort()).toEqual(chords!.split(', ').sort());
    }
  );

  it('the diagrams beside the tab show the same shapes', () => {
    const shown = writtenExercises.flatMap(({ chords }) => chords?.split(', ') ?? []);
    for (const name of shown) {
      const diagram = voicingForChord(name);
      expect(diagram?.name).toBe(name);
      expect(diagram?.frets.map((fret) => fret ?? 'x').join('')).toBe(SHAPES[name]);
    }
  });
});

/** Beats from the last strum of a chord to the first one of the next, the same at every change of a step. */
function beatsToChange(system: System): number {
  const played = system.moments.map((moment, beat) => ({ ...moment, beat })).filter(isPlayed);
  const gaps = played.flatMap((moment, i) => {
    const before = played[i - 1];
    const isChange = before && nameAt(system, before.at) !== nameAt(system, moment.at);
    return isChange ? [moment.beat - before.beat] : [];
  });
  expect(new Set(gaps).size).toBe(1);
  return gaps[0];
}

const hintOf = (key: string): string =>
  writtenExercises.find((exercise) => exercise.key.startsWith(key))!.notes;
/** String 6 is the low E, as students count them. */
const stringNumber = (index: number): number => 6 - index;
const firstString = (frets: string): number => stringNumber(frets.search(/\d/));
/** Where the app's diagram of a chord puts a finger, 1 = index. */
function fingerAt(name: string, finger: number): { string: number; fret: number } {
  const { fingers, frets } = voicingForChord(name)!;
  const index = fingers.indexOf(finger);
  return { string: stringNumber(index), fret: frets[index]! };
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function raised(chord: string, frets: number): string {
  const [, root, kind] = chord.match(/^([A-G]#?)(.*)$/)!;
  return NOTES[(NOTES.indexOf(root) + frets) % 12] + kind;
}

describe('what each exercise claims', () => {
  it('tuning: open strings from the thickest, then pairs that sound the same', () => {
    const [tuner, pairs, byEar] = systemsOf('tuning');
    expect(tuner.moments.map(pitches)).toEqual(STANDARD_TUNING_MIDI.map((pitch) => [pitch]));
    expect(tuner.rows[0].map(({ text }) => text)).toEqual([...TAB_LABELS].reverse());
    for (const system of [tuner, pairs, byEar]) {
      for (const { at, frets } of system.moments.filter(isPlayed)) {
        expect(textAt(system, at, /^\d$/)).toBe(String(firstString(frets)));
      }
    }

    const played = pairs.moments.filter(isPlayed);
    expect(played).toHaveLength(10);
    for (let i = 0; i < played.length; i += 2) {
      const [fretted, open] = [played[i], played[i + 1]];
      expect(pitches(fretted)).toEqual(pitches(open));
      expect([firstString(fretted.frets), firstString(open.frets)]).toEqual([6 - i / 2, 5 - i / 2]);
      expect(open.frets).toContain('0');
      const fret = fretted.frets.replace(/x/g, '');
      if (fret !== '5') {
        const pair = `w parze ${6 - i / 2} i ${5 - i / 2}`;
        expect(hintOf('tuning')).toContain(`tylko ${pair} jest to próg ${fret}.`);
      }
    }
    expect(byEar.moments.filter(isPlayed).map(({ frets }) => frets)).toEqual(
      ['5xxxxx', 'x0xxxx', '5xxxxx', 'x0xxxx'] // the same A, on string 6 and on string 5
    );
  });

  it('chord change: one thing harder in every step, in the direction of the next song', () => {
    const steps = systemsOf('chord-change');
    const beatsOfChord = (step: System) => step.moments.length / names(step).length;
    expect(steps.map((step) => [beatsToChange(step), beatsOfChord(step)])).toEqual([
      [4, 4],
      [2, 4],
      [1, 4],
      [1, 2],
    ]);
    const order = ['G', 'D', 'C'];
    for (const step of steps.slice(0, 3)) {
      expect(names(step).map(({ text }) => text)).toEqual(order);
    }
    // The other three changes come slowly first, in the time step 2 gives.
    expect(hintOf('chord-change')).toContain(`krok 2 od końca: ${order.toReversed().join(', ')}.`);
  });

  it('chord change: the last step, played round and round, makes every change both ways', () => {
    const loop = names(systemsOf('chord-change')[3]).map(({ text }) => text);
    const changes = loop.map((name, i) => `${name}-${loop[(i + 1) % loop.length]}`);
    expect(changes.sort()).toEqual(['C-D', 'C-G', 'D-C', 'D-G', 'G-C', 'G-D']);
  });

  it('eighths: down strums, down and up, then D-DU-UDU', () => {
    const strums = systemsOf('strumming-eighths').map((system) =>
      system.moments
        .filter(isPlayed)
        .map(({ at }) => textAt(system, at, /^([1-4]|i)$/))
        .join(' ')
    );
    expect(strums).toEqual(['1 2 3 4', '1 i 2 i 3 i 4 i', '1 2 i i 4 i']);
  });

  it('palm mute: long against short, then short, short, long with a beat left for the move', () => {
    const steps = systemsOf('palm-mute').map((system) => {
      const marks = system.rows.flat().filter(({ text }) => text.startsWith('PM'));
      const isMuted = (at: number) => marks.some((m) => m.at <= at && at < m.at + m.text.length);
      return system.moments
        .map((moment) => (!isPlayed(moment) ? '-' : isMuted(moment.at) ? 's' : 'L'))
        .join('');
    });
    expect(steps).toEqual(['L-L-s-s-', 'ssL-', 'ssL-', 'ssL-ssL-']);
  });

  it('F: the harder the shape, the more beats there are to reach it', () => {
    expect(systemsOf('f-chord').map(beatsToChange)).toEqual([1, 2, 4]);
  });

  it('major and minor: one note, one fret lower', () => {
    const pairs = systemsOf('ear-major-minor')
      .slice(0, 2)
      .map((system) => system.moments.filter(isPlayed));
    for (const moments of pairs) {
      expect(moments).toHaveLength(6);
      for (let i = 0; i < moments.length; i += 2) {
        const [major, minor] = [pitches(moments[i]), pitches(moments[i + 1])];
        const lowered = major.map((pitch, string) => pitch - minor[string]).filter(Boolean);
        expect(lowered).toEqual([1]);
      }
    }
  });

  it('major and minor: the last step mixes all six and does not say which is which', () => {
    const mixed = systemsOf('ear-major-minor')[2];
    expect(mixed.rows).toEqual([]);
    const played = mixed.moments.filter(isPlayed).map(({ frets }) => frets);
    expect(played).toEqual(['Am', 'E', 'D', 'Em', 'A', 'Dm'].map((name) => SHAPES[name]));
  });

  it('capo: the same bars, and the names they sound as', () => {
    const [open, ...withCapo] = systemsOf('capo');
    expect(withCapo.map(({ heading }) => Number(heading.match(/progu (\d)/)?.[1]))).toEqual([5, 2]);
    for (const system of withCapo) {
      expect(system.lines).toEqual(open.lines);
      const fret = Number(system.heading.match(/progu (\d)/)?.[1]);
      const sounding = system.rows[1].map(({ text }) => text.slice(1, -1));
      expect(sounding).toEqual(names(system).map(({ text }) => raised(text, fret)));
    }
    expect(hintOf('capo')).toContain(
      `G z kapodastrem na progu 5 to ten sam akord co zwykłe ${raised('G', 5)}.`
    );
    expect(hintOf('capo')).toContain(`a 3 przy kapodastrze na progu 5 to próg ${3 + 5}.`);
  });

  it('the hints name the strings and the fingers of the diagrams', () => {
    const [change, mute, f] = [hintOf('chord-change'), hintOf('palm-mute'), hintOf('f-chord')];
    expect(change).toContain(
      `C graj od struny ${firstString(SHAPES.C)}, D od struny ${firstString(SHAPES.D)}.`
    );
    const [g, d, c] = ['G', 'D', 'C'].map((name) => fingerAt(name, 3));
    expect([d.fret, c.fret]).toEqual([g.fret, g.fret]);
    expect(change).toContain(
      `serdeczny zawsze stoi na progu ${g.fret}, zmienia tylko strunę: w G na ${g.string}, w D na ${d.string}, w C na ${c.string}.`
    );

    expect(SHAPES.E5.slice(0, 3)).toBe(SHAPES.Em.slice(0, 3));
    for (const name of ['G5', 'F5']) {
      const [index, third, little] = [1, 3, 4].map((finger) => fingerAt(name, finger));
      expect([third.fret, little.fret]).toEqual([index.fret + 2, index.fret + 2]);
      expect(mute).toContain(
        `wskazujący na strunie ${index.string}, a dwa progi dalej serdeczny na strunie ${third.string} i mały na strunie ${little.string}.`
      );
    }

    // Steps 1 and 2: the index finger stays, from C and from Am; the small F is Fmaj7 with it laid flat.
    for (const name of ['Fmaj7', 'Am']) expect(fingerAt(name, 1)).toEqual(fingerAt('C', 1));
    expect(SMALL_F.slice(0, 5)).toBe(SHAPES.Fmaj7.slice(0, 5));
    expect(f).toContain(`wskazujący zostaje na strunie ${fingerAt('C', 1).string},`);
    const moves = [2, 3].map(
      (n) => `z ${fingerAt('C', n).string} na ${fingerAt('Fmaj7', n).string}`
    );
    expect(f).toContain(`środkowy ${moves[0]}, serdeczny ${moves[1]}.`);
    expect(fingerAt('Am', 2)).toEqual(fingerAt('C', 2));
    const [from, to] = [fingerAt('Am', 3), fingerAt('Fmaj7', 3)];
    expect(to.fret).toBe(from.fret + 1);
    expect(f).toContain(
      `Am zamiast C: środkowy idzie tak samo, a serdeczny ze struny ${from.string} na ${to.string}, o próg dalej.`
    );
    // Step 3: from C to the barre.
    expect(fingerAt('F', 3)).toEqual(fingerAt('C', 3));
    expect(f).toContain(
      `Serdeczny zostaje tam, gdzie w C, środkowy idzie na strunę ${fingerAt('F', 2).string}, a mały na strunę ${fingerAt('F', 4).string}.`
    );
  });
});
