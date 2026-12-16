import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fretboardQuery } from '@/components/theory/reader/chapter-content.helpers';
import { parseViewFromSearch } from '@/components/fretboard/fretboard-view.helpers';
import { CHORD_DEFINITIONS, SCALE_DEFINITIONS } from '@/lib/music-theory';

import { parseChapter, parseChapters, planChapters } from '../theory-course-core';

const file = (name: string, head: string, body = '# Tytuł\n\nTreść') => ({
  name,
  text: `---\n${head}\n---\n${body}`,
});

describe('theory course import', () => {
  it('reads title, excerpt and order from a chapter file', () => {
    const chapter = parseChapter(
      file('03-dur.md', "title: 'Skala durowa'\nexcerpt: \"Krótko, a 'tak'.\"")
    );
    expect(chapter).toEqual({
      title: 'Skala durowa',
      excerpt: "Krótko, a 'tak'.",
      content: '# Tytuł\n\nTreść\n',
      sortOrder: 3,
    });
  });

  it('rejects a file it cannot place', () => {
    expect(() => parseChapter(file('dur.md', 'title: X'))).toThrow(/number/);
    expect(() => parseChapter({ name: '01-a.md', text: '# bez frontmattera' })).toThrow(
      /frontmatter/
    );
    expect(() => parseChapter(file('01-a.md', 'excerpt: tylko'))).toThrow(/title/);
    expect(() => parseChapters([file('01-a.md', 'title: A'), file('01-b.md', 'title: B')])).toThrow(
      /sortOrder/
    );
  });

  it('updates chapters it finds by title and adds the rest, never deleting', () => {
    const chapters = parseChapters([file('02-b.md', 'title: B'), file('01-a.md', 'title: A')]);
    const plan = planChapters(chapters, [
      { id: 'l-a', title: 'A' },
      { id: 'l-old', title: 'Stary' },
    ]);
    expect(plan.map((a) => [a.kind, a.chapter.title])).toEqual([
      ['update', 'A'],
      ['insert', 'B'],
    ]);
  });
});

describe('the scales course files', () => {
  const dir = join(__dirname, '..', 'theory-scales-course');
  const chapters = parseChapters(
    readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))
  );
  const blocks = chapters.flatMap((c) =>
    [...c.content.matchAll(/```fretboard\n([\s\S]*?)```/g)].map((m) => ({ c: c.title, body: m[1] }))
  );

  it('has seven chapters, each with a board to play', () => {
    expect(chapters).toHaveLength(7);
    for (const c of chapters) expect(blocks.some((b) => b.c === c.title)).toBe(true);
  });

  it('opens every board block on a view the fretboard knows', () => {
    for (const { body } of blocks) {
      const query = fretboardQuery({
        type: 'element',
        tagName: 'pre',
        properties: {},
        children: [
          {
            type: 'element',
            tagName: 'code',
            properties: { className: ['language-fretboard'] },
            children: [{ type: 'text', value: body }],
          },
        ],
      });
      expect(query).not.toBeNull();
      const params = new URLSearchParams(query!);
      const scale = params.get('scale');
      const chord = params.get('chord');
      if (scale) expect(SCALE_DEFINITIONS).toHaveProperty(scale);
      if (chord) expect(CHORD_DEFINITIONS).toHaveProperty(chord);
      if (params.get('position') === '1') expect(params.get('caged')).toMatch(/^[EACGD]$/);
      expect(parseViewFromSearch(query!)).toBeDefined();
    }
  });
});
