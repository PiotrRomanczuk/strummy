/** The chord chart beside a student's homework: the drill's chords, else the song's, each once, six at most. */

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { StudentChordChart } from './StudentAssignments.ChordChart';

const chart = async (songChords: string | null, chordIds: string[] = []) => {
  const { container } = await renderServerTree(
    <StudentChordChart chordIds={chordIds} songChords={songChords} />
  );
  return [...container.querySelectorAll('svg')].map((svg) => svg.getAttribute('aria-label'));
};
const diagrams = (...names: string[]) => names.map((name) => `${name} chord diagram`);

describe('StudentChordChart', () => {
  it.each([
    ['{G,e,b,C}', ['G', 'Em', 'Bm', 'C']],
    ['Am, G, Am', ['Am', 'G']],
    ['Refren: a H7', ['Am', 'B7']],
  ])('draws the chords of %p', async (field, names) => {
    expect(await chart(field)).toEqual(diagrams(...names));
  });

  it('draws the drill instead when there is one', async () => {
    expect(await chart('Am, G', ['C-open'])).toEqual(diagrams('C'));
  });

  it('stops at six', async () => {
    expect(await chart('C D E F G A B')).toHaveLength(6);
  });

  it.each([null, '', 'Various'])('shows nothing for %p', async (field) => {
    expect(await chart(field)).toEqual([]);
  });
});
