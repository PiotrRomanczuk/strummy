/**
 * @jest-environment node
 */

import { hasCollaborationEnded, withoutEndedPairs } from './ended-collaboration';

type Client = Parameters<typeof withoutEndedPairs>[0];
type Link = { teacher_id: string; student_id: string; ended_at: string | null };

const row = (teacher_id: string, student_id: string) => ({ teacher_id, student_id });
const active = (teacher: string, student: string) => ({ ...row(teacher, student), ended_at: null });
const ended = (teacher: string, student: string) => ({
  ...row(teacher, student),
  ended_at: '2026-12-01T10:00:00Z',
});

/** A client over `links`; `reads` are the student ids asked for, one list per request. */
function clientWith(links: Link[], error: { message: string } | null = null) {
  const reads: string[][] = [];
  const answer = async (_column: string, ids: string[]) => {
    reads.push(ids);
    const data = links.filter((link) => ids.includes(link.student_id));
    return error ? { data: null, error } : { data, error };
  };
  const client = { from: () => ({ select: () => ({ in: answer }) }) } as never as Client;
  return { client, reads };
}

describe('hasCollaborationEnded', () => {
  it.each<[string, Link[], boolean]>([
    ['an active link', [active('t', 's')], false],
    ['an ended link', [ended('t', 's')], true],
    ['ended and started again', [ended('t', 's'), active('t', 's')], false],
    ['started again, the active link read first', [active('t', 's'), ended('t', 's')], false],
    ['never linked', [], false],
    ["only the student's other teacher ended", [ended('other', 's')], false],
    ["only the student's other teacher is active", [ended('t', 's'), active('other', 's')], true],
  ])('%s', async (_case, links, expected) => {
    const { client } = clientWith(links);
    await expect(hasCollaborationEnded(client, row('t', 's'))).resolves.toBe(expected);
  });
});

describe('withoutEndedPairs', () => {
  it('asks for each student once, 100 at a time, and misses none', async () => {
    const students = Array.from({ length: 250 }, (_, i) => `s${i}`);
    const { client, reads } = clientWith(
      students.map((id, i) => (i % 2 ? ended('t', id) : active('t', id)))
    );
    const rows = [...students, ...students].map((id) => row('t', id));
    const kept = await withoutEndedPairs(client, rows);
    expect(reads.map((ids) => ids.length)).toEqual([100, 100, 50]);
    expect(kept).toEqual(rows.filter((_, i) => i % 2 === 0));
  });

  it('throws when the links cannot be read, instead of keeping or dropping every row', async () => {
    const { client } = clientWith([], { message: 'connection reset' });
    await expect(withoutEndedPairs(client, [row('t', 's')])).rejects.toThrow('connection reset');
  });
});
