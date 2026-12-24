/**
 * What the database answers to a search built by `containsFilter`: exactly the rows whose text contains what was
 * typed, whatever was typed. Characters that mean something to PostgREST (`,` `(` `)` `"` `\` `*`) or to Postgres
 * (`%` `_` and regular expressions) are only text here; none of them widens, narrows or breaks the filter.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { searchTopbar } from '@/app/actions/topbar-search';
import { getSongsForList } from '@/lib/services/songs-list-queries';
import { getUsersPage } from '@/lib/services/users-list-queries';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  type SeededUser,
} from '@/lib/testing/rls';

import { containsFilter } from './filter-pattern';

/** Neighbours on purpose: each special title has a twin without the special character, which must not match. */
const TITLES = [
  'Hey, Jude',
  'Hey Jude',
  'Sweet Home (live)',
  'Sweet Home live',
  'the "best" of',
  'the best of',
  'back\\slash',
  'backslash',
  'a_b',
  'aXb',
  '100% pure',
  '100 lat',
  'F**k You',
  'Fork You',
  "Sweet Child O' Mine",
  'Zażółć gęślą jaźń',
  'emoji 🎸 song',
  'two\nlines',
  '(a|b)+ [c] {1,9} ^$ ?',
];

const TERMS = [
  ...TITLES,
  // Letter case, also of Polish letters, does not matter.
  'HEY, jude',
  'ZAŻÓŁĆ',
  // Single characters that used to be dropped or read as wildcards.
  ...[',', '(', ')', '"', '\\', '%', '_', '*', '.', '|', '$', "'"],
  // Text shaped like filter syntax, or like a regular expression.
  'x,id.not.is.null',
  'x"),or(id.not.is.null',
  'x\\",id.not.is.null,title.eq.\\"',
  'back\\slash"',
  '***=',
  '.*',
  '(?i)hey',
  'null',
];

describeIfRls('searching for what was typed', () => {
  const service = () => createServiceClient();
  const author = `srch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let titles: string[] = [];

  beforeAll(async () => {
    titles = TITLES.map((title) => rlsSongTitle(title));
    const { error } = await service()
      .from('songs')
      .insert(titles.map((title) => ({ title, author })));
    if (error) throw new Error(`seed songs failed: ${error.message}`);
  }, 30_000);

  afterAll(async () => {
    const { error } = await service().from('songs').delete().eq('author', author);
    if (error) throw new Error(`songs cleanup failed: ${error.message}`);
  });

  it.each(TERMS)('%j finds the titles that contain it, and no other', async (term) => {
    const { data, error } = await service()
      .from('songs')
      .select('title')
      .eq('author', author)
      .or(containsFilter(['title', 'category'], term)!);

    expect(error).toBeNull();
    const expected = titles.filter((title) => title.toLowerCase().includes(term.toLowerCase()));
    expect((data ?? []).map((song) => song.title).sort()).toEqual(expected.sort());
  });

  describe('in the lists', () => {
    let admin: SeededUser;
    let student: Awaited<ReturnType<typeof createRlsUser>>;

    beforeAll(async () => {
      // Not demo accounts: people outside the demo do not see those.
      const real = { is_development: false };
      admin = await createSignedInRlsUser(service(), 'admin', 'search', real);
      student = await createRlsUser(service(), 'student', 'search', {
        ...real,
        email: `jan_kowalski@${author}.test`,
        full_name: `Jan (Nowy) ${author}`,
      });
      await actAs(admin);
    }, 60_000);

    afterAll(async () => {
      for (const user of [admin, student]) {
        if (user) await service().auth.admin.deleteUser(user.userId);
      }
    });

    const people = async (search: string) => {
      const scope = { profileId: admin.id, isAdmin: true, isTeacher: false, isStudent: false };
      return (await getUsersPage(scope, { search })).users.map((user) => user.id);
    };

    it('people: an e-mail with an underscore, a name with brackets', async () => {
      expect(await people(`jan_kowalski@${author}`)).toEqual([student.id]);
      expect(await people(`(nowy) ${author}`)).toEqual([student.id]);
      expect(await people(`janXkowalski@${author}`)).toEqual([]);
    });

    it('songs: the title search, and the counts beside it, take the text literally', async () => {
      const list = (search: string) =>
        getSongsForList(
          { id: admin.userId },
          { isAdmin: true, isTeacher: false, isStudent: false },
          { sort: 'title', page: 1, author, search }
        );

      const comma = await list('Hey, Jude');
      expect(comma.songs.map((song) => song.title)).toEqual([rlsSongTitle('Hey, Jude')]);
      expect(comma).toMatchObject({ total: 1, breakdown: { unset: 1 } });
      expect(await list('%')).toMatchObject({ total: 1, breakdown: { unset: 1 } });
    });

    it('the top bar: a song and a student', async () => {
      const songs = (await searchTopbar('a_b')).songs.map((song) => song.title);
      expect(songs).toContain(rlsSongTitle('a_b'));
      expect(songs).not.toContain(rlsSongTitle('aXb'));
      expect((await searchTopbar(`(Nowy) ${author}`)).students).toEqual([
        { id: student.id, name: `Jan (Nowy) ${author}` },
      ]);
    });
  });
});
