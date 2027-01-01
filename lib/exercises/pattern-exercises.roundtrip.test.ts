import { exerciseDrafts, patternExercises } from '.';
import type { TabNote } from './exercise.types';

/** Lines of a tab read top (high e, string 5) to bottom (low E, string 0). */
function parseBar(segments: string[]): TabNote[] {
  const found = segments.flatMap((segment, line) =>
    [...segment.matchAll(/\d+/g)].map((match) => {
      const before = segment[match.index - 1];
      const note: TabNote = { string: 5 - line, fret: Number(match[0]) };
      if (before === 'h' || before === 'p') note.link = before;
      return { column: match.index, note };
    })
  );
  return found.sort((a, b) => a.column - b.column).map(({ note }) => note);
}

function parseTab(tab: string): TabNote[][] {
  return tab.split('\n\n').flatMap((system) => {
    // "e|bar|bar|" → ["bar", "bar"]
    const lines = system.split('\n').map((line) => line.split('|').slice(1, -1));
    return lines[0].map((_, bar) => parseBar(lines.map((line) => line[bar])));
  });
}

const tabs = new Map(patternExercises().map((exercise) => [exercise.key, exercise.tab]));

it.each(exerciseDrafts())('$key: the rendered tab reads back as its notes', ({ key, bars }) => {
  expect(parseTab(tabs.get(key) ?? '')).toEqual(bars);
});

it('the parser reads links and two-digit frets across systems', () => {
  const system = ['e|------|', 'B|-10h12|', 'G|------|', 'D|------|', 'A|------|', 'E|------|'];

  expect(parseTab([system.join('\n'), system.join('\n')].join('\n\n'))).toEqual(
    Array(2).fill([
      { string: 4, fret: 10 },
      { string: 4, fret: 12, link: 'h' },
    ])
  );
});
