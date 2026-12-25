/**
 * Pure part of the theory-course import: chapter files → rows, and what an
 * import would change in a course that may already exist. No I/O here.
 */

export interface ChapterFile {
  /** File name, e.g. `03-skala-durowa.md`; its number is the chapter's order. */
  name: string;
  text: string;
}

export interface Chapter {
  title: string;
  excerpt: string | null;
  content: string;
  sortOrder: number;
}

export interface ExistingLesson {
  id: string;
  title: string;
}

export type ChapterAction =
  { kind: 'insert'; chapter: Chapter } | { kind: 'update'; id: string; chapter: Chapter };

/**
 * Blocks the reader turns into something to play, hear or click (owner rule, 2026-12-21: every theory
 * chapter gets an interactivity review and ships with at least one of these).
 */
export const INTERACTIVE_BLOCKS = ['fretboard', 'bars', 'chord', 'strum', 'check'] as const;

const NAMED_FENCE = /^```(\w+)[ \t]*$/gm;

/** The interactive blocks a chapter's Markdown holds, in order (one entry per block). */
export function interactiveBlocks(content: string): string[] {
  const kinds: readonly string[] = INTERACTIVE_BLOCKS;
  return [...content.matchAll(NAMED_FENCE)].map((m) => m[1]).filter((kind) => kinds.includes(kind));
}

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/;
const FIELD = /^(title|excerpt):\s*(.+)$/gm;

function unquote(value: string): string {
  const v = value.trim();
  const quoted = /^(['"])([\s\S]*)\1$/.exec(v);
  return quoted ? quoted[2].replace(quoted[1] === "'" ? /''/g : /\\"/g, quoted[1]) : v;
}

/** One chapter from its file: title and excerpt from the frontmatter, the rest is the body. */
export function parseChapter(file: ChapterFile): Chapter {
  const order = /^(\d+)-/.exec(file.name);
  if (!order) throw new Error(`${file.name}: name must start with its number (01-…)`);
  const head = FRONTMATTER.exec(file.text);
  if (!head) throw new Error(`${file.name}: missing --- frontmatter ---`);
  const fields: Record<string, string> = {};
  for (const [, key, value] of head[1].matchAll(FIELD)) fields[key] = unquote(value);
  if (!fields.title) throw new Error(`${file.name}: frontmatter has no title`);
  if (fields.excerpt && fields.excerpt.length > 500) {
    throw new Error(`${file.name}: excerpt longer than 500 characters`);
  }
  return {
    title: fields.title,
    excerpt: fields.excerpt ?? null,
    content: `${file.text.slice(head[0].length).trim()}\n`,
    sortOrder: Number(order[1]),
  };
}

/** Chapters in file order; two files with the same number or title are an error. */
export function parseChapters(files: ChapterFile[]): Chapter[] {
  const chapters = files.map(parseChapter).sort((a, b) => a.sortOrder - b.sortOrder);
  for (const key of ['sortOrder', 'title'] as const) {
    const seen = new Set(chapters.map((c) => c[key]));
    if (seen.size !== chapters.length) throw new Error(`two chapters share a ${key}`);
  }
  return chapters;
}

/**
 * What to write: a chapter whose title the course already has is updated in
 * place (so a re-run after editing a file fixes the text), any other is added.
 * Lessons the files do not mention are left alone — the import never deletes.
 */
export function planChapters(chapters: Chapter[], existing: ExistingLesson[]): ChapterAction[] {
  const byTitle = new Map(existing.map((l) => [l.title, l.id]));
  return chapters.map((chapter) => {
    const id = byTitle.get(chapter.title);
    return id ? { kind: 'update', id, chapter } : { kind: 'insert', chapter };
  });
}
