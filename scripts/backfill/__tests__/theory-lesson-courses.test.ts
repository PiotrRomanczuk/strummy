import { chapterBlock } from '@/components/theory/reader/blocks/chapter-blocks.helpers';

import { LESSON_COURSES } from '../2026-12-theory-lesson-courses';
import { SCALES_COURSE } from '../2026-12-theory-scales-course';
import { interactiveBlocks } from '../theory-course-core';
import { parseArgs, readChapters } from '../theory-course-import';

const FENCE = /^```(\w*)\n([\s\S]*?)^```$/gm;
const BLOCKS = ['bars', 'chord', 'strum', 'check'];

const courses = LESSON_COURSES.map((course) => ({ course, chapters: readChapters(course.dir) }));
const fences = courses.flatMap(({ course, chapters }) =>
  chapters.flatMap((chapter) =>
    [...chapter.content.matchAll(FENCE)].map(([, language, text]) => ({
      where: `${course.title} / ${chapter.title}`,
      language,
      text,
    }))
  )
);

describe('the lesson-note theory courses', () => {
  it('has five courses with 24 chapters, numbered from 1 without gaps', () => {
    expect(courses.map(({ chapters }) => chapters.length)).toEqual([5, 5, 5, 4, 5]);
    for (const { chapters } of courses) {
      expect(chapters.map((c) => c.sortOrder)).toEqual(chapters.map((_, i) => i + 1));
    }
  });

  it('gives every course its own title, apart from the scales course too', () => {
    const titles = [...LESSON_COURSES, SCALES_COURSE].map((c) => c.title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('gives every chapter an excerpt and no heading that repeats the title', () => {
    for (const { chapters } of courses) {
      for (const chapter of chapters) {
        expect(chapter.excerpt).toBeTruthy();
        expect(chapter.content).not.toMatch(/^# /m);
      }
    }
  });

  it('uses only code blocks the reader draws, and every one parses', () => {
    const named = fences.filter((f) => f.language !== '');
    expect(named.length).toBeGreaterThan(0);
    for (const { where, language, text } of named) {
      expect([where, BLOCKS.includes(language)]).toEqual([where, true]);
      expect([where, chapterBlock(language, text) !== null]).toEqual([where, true]);
    }
  });

  it('uses each kind of block at least once', () => {
    for (const kind of BLOCKS) expect(fences.some((f) => f.language === kind)).toBe(true);
  });

  it('does not close a code block it never opened', () => {
    for (const { chapters } of courses) {
      for (const chapter of chapters) {
        expect((chapter.content.match(/^```/gm) ?? []).length % 2).toBe(0);
      }
    }
  });
});

describe('interactivity of the courses kept in the repo', () => {
  const all = [...LESSON_COURSES, SCALES_COURSE].flatMap((course) =>
    readChapters(course.dir).map((chapter) => ({
      where: `${course.title} / ${chapter.title}`,
      chapter,
    }))
  );

  it('finds named interactive blocks and ignores plain code blocks', () => {
    const content =
      'Tekst\n\n```\ne|--5--|\n```\n\n```check\nPytanie\n---\nOdpowiedź\n```\n\n```chord\nAm x02210\n```\n';
    expect(interactiveBlocks(content)).toEqual(['check', 'chord']);
    expect(interactiveBlocks('Sam tekst i ```kod w linii```.')).toEqual([]);
  });

  it('gives every chapter at least one block to play, hear or click', () => {
    expect(all.length).toBe(31);
    const without = all.filter(({ chapter }) => interactiveBlocks(chapter.content).length === 0);
    expect(without.map(({ where }) => where)).toEqual([]);
  });
});

describe('course script arguments', () => {
  it('needs an owner and exactly one of --dry-run and --commit', () => {
    expect(parseArgs(['--dry-run'])).toBeNull();
    expect(parseArgs(['--owner', 'a@b.c'])).toBeNull();
    expect(parseArgs(['--owner', 'a@b.c', '--dry-run', '--commit'])).toBeNull();
    expect(parseArgs(['--owner', 'a@b.c', '--commit', '--publish'])).toEqual({
      owner: 'a@b.c',
      commit: true,
      remote: false,
      publish: true,
    });
  });
});
