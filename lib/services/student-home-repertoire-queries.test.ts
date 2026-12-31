/** A repertoire that could not be read is not an empty repertoire. */

import { getStudentHomeRepertoire } from './student-home-repertoire-queries';
import { createClient } from '@/lib/supabase/server';
import { createMockQueryBuilder } from '@/lib/testing/integration-helpers';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), warn: jest.fn() } }));

const answer = (data: unknown, error: unknown) =>
  jest.mocked(createClient).mockResolvedValue({
    from: () => createMockQueryBuilder(data, error),
  } as never);

describe('getStudentHomeRepertoire', () => {
  it('throws when the read fails, so the dashboard shows its error page', async () => {
    answer(null, { code: '57014', message: 'canceling statement' });
    await expect(getStudentHomeRepertoire('profile-1')).rejects.toThrow(
      'Could not load the repertoire'
    );
  });

  it('answers an empty list for a student with no songs', async () => {
    answer([], null);
    expect(await getStudentHomeRepertoire('profile-1')).toEqual([]);
  });
});
