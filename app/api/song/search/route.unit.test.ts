/**
 * How GET /api/song/search writes what was typed into the filter it sends to the database: always as one quoted
 * value. The filter itself (`containsFilter`) is tested in lib/supabase/filter-pattern.test.ts; which songs are
 * found, and for whom, on the real database in route.rls.test.ts.
 */

import { NextRequest } from 'next/server';
import { GET } from '@/app/api/song/search/route';
import { createClient } from '@/lib/supabase/server';

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (_req: Request, _options: unknown, handler: () => Promise<Response>) => handler(),
}));

describe('the filter GET /api/song/search sends', () => {
  const or = jest.fn();

  beforeEach(() => {
    or.mockReset();
    const query: Record<string, jest.Mock> = { or };
    for (const step of ['from', 'select', 'is', 'range']) query[step] = jest.fn(() => query);
    query.order = jest.fn().mockResolvedValue({ data: [], error: null, count: 0 });
    or.mockReturnValue(query);
    (createClient as jest.Mock).mockResolvedValue(query);
  });

  const search = (query: Record<string, string>) =>
    GET(new NextRequest(`http://localhost/api/song/search?${new URLSearchParams(query)}`));

  it('looks for the text in the title, the author and the chords', async () => {
    expect((await search({ q: 'stairway' })).status).toBe(200);
    expect(or.mock.calls).toEqual([
      ['title.imatch."***=stairway",author.imatch."***=stairway",chords.imatch."***=stairway"'],
    ]);
  });

  it('keeps a condition typed into the search as text', async () => {
    // Outside the quotes the comma would start a condition of its own.
    await search({ q: 'rock,title.eq.admin' });
    const value = '"***=rock,title.eq.admin"';
    expect(or.mock.calls).toEqual([
      [`title.imatch.${value},author.imatch.${value},chords.imatch.${value}`],
    ]);
  });

  it('sends no text filter when there is nothing to search for', async () => {
    expect((await search({ q: '  ', author: ' ' })).status).toBe(200);
    expect(or).not.toHaveBeenCalled();
  });

  it('narrows by a part of the author, as text', async () => {
    await search({ author: 'AC/DC "live"' });
    expect(or.mock.calls).toEqual([['author.imatch."***=AC/DC \\"live\\""']]);
  });
});
