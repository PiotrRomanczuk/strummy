/**
 * A demo account reads a song's techniques, card review and exercises and does
 * not change them, whatever its role (migration 20261224184500). Everybody else
 * keeps what the tables' own policies give them:
 *
 *                       read                 add     change          delete
 *   song_techniques     who reads the song   staff   staff           staff
 *   song_card_reviews   staff                staff   staff           nobody
 *   song_exercises      staff                staff   author, admin   author, admin
 *
 * A refused change or delete is either an error or 0 rows, so every case looks
 * at the stored rows with the service role instead of trusting the answer.
 *
 * The demo accounts are made here, with an address in the demo domain: the
 * other fixtures carry is_development too, but are not demo accounts.
 */
import {
  createSignedInRlsUser,
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsRunId,
  rlsUserMetadata,
  seedTwoTeachers,
  signInAs,
  type RlsRole,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Table = 'song_techniques' | 'song_card_reviews' | 'song_exercises';
type Values = Record<string, unknown>;
type Who = Pick<SeededUser, 'id' | 'client'>;
type Ordinary = 'teacherA' | 'teacherB' | 'studentA1' | 'admin';
type Step = 'add' | 'change' | 'delete';

const RECORDING = { recording_url: 'https://www.youtube.com/watch?v=bO28lB1uwp4' };

/** Per table: the row a save writes, signed by its author, and one change to it. */
const TABLES: Record<Table, { row: (author: string) => Values; change: Values }> = {
  song_techniques: {
    row: () => ({ note_count: 100, techniques: { slide: 3 } }),
    change: { techniques: { slide: 9 } },
  },
  song_card_reviews: {
    row: (author) => ({ ...RECORDING, approved_groups: ['verse:I'], updated_by: author }),
    change: { approved_groups: [] },
  },
  song_exercises: {
    row: (author) => ({
      ...RECORDING,
      part_n: 1,
      name: 'Main riff',
      kind: 'riff',
      created_by: author,
    }),
    change: { tempo_percent: 60 },
  },
};
const TABLE_NAMES = Object.keys(TABLES) as Table[];

const ALL: Step[] = ['add', 'change', 'delete'];
/** The sentence of demo_account_shared_data_guard: a policy's refusal reads differently. */
const REFUSED = 'This action is not available on test accounts';

describeIfRls('demo accounts and the side tables of a song', () => {
  const tag = `side-${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  const userIds: string[] = [];
  const demo = {} as Record<RlsRole, Who>;
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const ordinary = (name: Ordinary): Who => (name === 'admin' ? admin : fx[name]);

  const signInDemo = async (role: RlsRole): Promise<Who> => {
    const email = `rls-demo-${role}-${tag}@strummy.app`;
    const { data, error } = await fx.service.auth.admin.createUser({
      email,
      password: RLS_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: rlsUserMetadata(),
    });
    if (error) throw new Error(`demo ${role}: ${error.message}`);
    userIds.push(data.user.id);
    const profile = await fx.service
      .from('profiles')
      .update({
        is_admin: role === 'admin',
        is_teacher: role === 'teacher',
        is_student: role === 'student',
        is_development: true,
      })
      .eq('user_id', data.user.id)
      .select('id')
      .single();
    if (profile.error) throw new Error(`demo ${role} profile: ${profile.error.message}`);
    return { id: profile.data.id, client: await signInAs(email, RLS_TEST_PASSWORD) };
  };

  const stored = async (table: Table, songId: string) => {
    const { data, error } = await fx.service.from(table).select('*').eq('song_id', songId);
    if (error) throw new Error(`reading ${table}: ${error.message}`);
    return data;
  };

  /** A new song of `author`'s with one stored row signed by them. */
  const songWithRow = async (table: Table, author: Who) => {
    const songId = await fx.seedSong(tag, author.id);
    const row = { song_id: songId, ...TABLES[table].row(author.id) };
    const { error } = await fx.service.from(table).insert(row);
    if (error) throw new Error(`seed ${table}: ${error.message}`);
    return songId;
  };

  /** `who` adds a row to an empty song of `author`'s, then changes and deletes the row `author` saved. */
  const attempt = async (table: Table, who: Who, author: Who) => {
    const emptySong = await fx.seedSong(tag, author.id);
    const song = await songWithRow(table, author);
    const before = await stored(table, song);
    const own = { song_id: emptySong, ...TABLES[table].row(who.id) };

    const add = await who.client.from(table).insert(own);
    const change = await who.client.from(table).update(TABLES[table].change).eq('song_id', song);
    const changed = await stored(table, song);
    const remove = await who.client.from(table).delete().eq('song_id', song);

    const happened: Record<Step, boolean> = {
      add: (await stored(table, emptySong)).length > 0,
      change: JSON.stringify(changed) !== JSON.stringify(before),
      delete: (await stored(table, song)).length === 0,
    };
    return {
      done: ALL.filter((step) => happened[step]),
      refusals: [add, change, remove].map(({ error }) => error?.message ?? null),
    };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', tag);
    userIds.push(admin.userId);
    demo.teacher = await signInDemo('teacher');
    demo.admin = await signInDemo('admin');
    demo.student = await signInDemo('student');
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    for (const id of userIds) {
      const { error } = await fx.service.auth.admin.deleteUser(id);
      if (error) failed.push(error.message);
    }
    // The songs, and with them every row of the three tables.
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 90_000);

  describe.each(TABLE_NAMES)('%s', (table) => {
    // The tables' policies let staff change the row: what refuses is the demo rule.
    // Nobody has a policy to delete a card review, so that answers 0 rows, not an error.
    it.each(['teacher', 'admin'] as const)(
      'a demo %s does not add, change or delete, also not their own row',
      async (role) => {
        const { done, refusals } = await attempt(table, demo[role], demo[role]);
        expect(done).toEqual([]);
        const onDelete = table === 'song_card_reviews' ? null : REFUSED;
        expect(refusals).toEqual([REFUSED, REFUSED, onDelete]);
      }
    );

    it('a demo student does not add, change or delete', async () => {
      const { done, refusals } = await attempt(table, demo.student, fx.teacherA);
      expect(done).toEqual([]);
      expect(refusals).toEqual([REFUSED, null, null]);
    });

    it('is read by a demo account like by any account of its role', async () => {
      const songId = await songWithRow(table, fx.teacherA);
      const rowsFor = async ({ client }: Who) => {
        const { data, error } = await client.from(table).select('song_id').eq('song_id', songId);
        return error ? error.message : data.length;
      };
      const forStudents = table === 'song_techniques' ? 1 : 0;
      for (const who of [demo.teacher, demo.admin, fx.teacherA, fx.teacherB, admin]) {
        expect(await rowsFor(who)).toBe(1);
      }
      for (const who of [demo.student, fx.studentA1]) expect(await rowsFor(who)).toBe(forStudents);
    });
  });

  it.each<[Table, Ordinary, Step[]]>([
    ['song_techniques', 'teacherA', ALL],
    ['song_techniques', 'teacherB', []],
    ['song_techniques', 'admin', ALL],
    ['song_techniques', 'studentA1', []],
    ['song_card_reviews', 'teacherA', ['add', 'change']],
    ['song_card_reviews', 'teacherB', []],
    ['song_card_reviews', 'admin', ['add', 'change']],
    ['song_card_reviews', 'studentA1', []],
    ['song_exercises', 'teacherA', ALL],
    ['song_exercises', 'teacherB', ['add']],
    ['song_exercises', 'admin', ALL],
    ['song_exercises', 'studentA1', []],
  ])("%s: %s keeps, on a row of teacher A's: %j", async (table, name, expected) => {
    expect((await attempt(table, ordinary(name), fx.teacherA)).done).toEqual(expected);
  });
});
