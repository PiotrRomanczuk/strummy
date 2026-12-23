/**
 * `public.anonymize_account` (migration 20261223150000, OpenProject #1882):
 * a student's deletion request carried out as an anonymisation.
 *
 * Seeds a student with a teacher link, a lesson whose notes and summary quote
 * the student's names, e-mail and phone and the parent's name, a transcript, a
 * lesson song, an assignment, a purchase, an AI chat, preferences, a private
 * note and a user_history row; then searches EVERY text/jsonb column of the
 * tables the function touches (audit_log and *_history included) for those
 * values. Refusals run first, while every fixture is still intact.
 *
 * ## Running this suite
 * Needs the RLS env AND RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`): the
 * search by value and the auth schema are not reachable through PostgREST.
 * The direct connection only reads. Everything written goes through the
 * service client and is deleted by id in afterAll, also when a test fails:
 * an anonymised profile has no auth account left, so it is deleted itself
 * (lessons, purchases and the rest cascade from it).
 */

import { randomInt } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';

import { readRlsDbUrl } from '../catalog';
import {
  createRlsUser,
  isRlsTestEnvAvailable,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  signInAs,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

const dbUrl = readRlsDbUrl();
const enabled = isRlsTestEnvAvailable() && dbUrl !== null;
const describeWithDb = enabled ? describe : describe.skip;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
const letters = (n: number) =>
  Array.from({ length: n }, () => String.fromCharCode(97 + randomInt(26))).join('');

/** Tables whose every text/jsonb column must be free of the person's values afterwards. */
const SEARCHED_TABLES = [
  'profiles',
  'lessons',
  'lesson_transcripts',
  'lesson_songs',
  'assignments',
  'package_purchases',
  'lesson_credit_entries',
  'ai_conversations',
  'ai_messages',
  'user_preferences',
  'student_private_notes',
  'audit_log',
  'lesson_history',
  'assignment_history',
  'user_history',
  'auth_events',
  'notification_log',
  'notification_queue',
  'in_app_notifications',
  'system_logs',
];

const COLUMNS_SQL = `
  select table_name as t, column_name as c from information_schema.columns
   where table_schema = 'public' and table_name = any($1)
     and (data_type in ('text', 'character varying', 'jsonb', 'json', 'ARRAY')
          or udt_name = 'citext')`;

/** "table.column" for every column holding any of the values (case-insensitive). */
async function columnsContaining(db: Client, values: string[]): Promise<string[]> {
  const { rows } = await db.query<{ t: string; c: string }>(COLUMNS_SQL, [SEARCHED_TABLES]);
  const needles = values.map((v) => v.toLowerCase());
  const hits: string[] = [];
  for (const { t, c } of rows) {
    const { rows: found } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.${t}
        where exists (select 1 from unnest($1::text[]) v where strpos(lower(${c}::text), v) > 0)`,
      [needles]
    );
    if (found[0].n > 0) hits.push(`${t}.${c}`);
  }
  const { rows: auth } = await db.query<{ n: number }>(
    `select count(*)::int as n from auth.users where lower(email) = any($1)`,
    [needles]
  );
  if (auth[0].n > 0) hits.push('auth.users.email');
  return hits;
}

type Person = {
  first: string;
  last: string;
  full: string;
  phone: string;
  phoneInText: string;
  parentName: string;
  parentEmail: string;
};

describeWithDb(
  enabled ? 'anonymize_account' : 'anonymize_account — RLS env or RLS_TEST_DB_URL unset',
  () => {
    let fx: TwoTeacherFixture;
    let service: SupabaseClient;
    let db: Client;
    let student: SeededUser;
    let admin: Awaited<ReturnType<typeof createRlsUser>> | null = null;
    let lessonId: string;
    let shadowId: string | null = null;
    const T = letters(6);
    const person: Person = {
      first: `Żaneta${T}`,
      last: `Kowalska${T}`,
      full: `Żaneta${T} Kowalska${T}`,
      phone: `+48 6${randomInt(10_000_000, 99_999_999)}`,
      phoneInText: '',
      parentName: `Bożena${T} Nowak${T}`,
      parentEmail: `parent-${T}@guitarcrm.local`,
    };
    // The phone as a teacher would type it in a note: dashes, no country code.
    const digits = person.phone.replace(/\D/g, '').slice(-9);
    person.phoneInText = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;

    const rpc = (client: SupabaseClient, id: string, grace?: number) =>
      client.rpc(
        'anonymize_account',
        grace === undefined ? { p_profile_id: id } : { p_profile_id: id, p_grace_days: grace }
      );

    const profileOf = async (id: string) => {
      const { data, error } = await service.from('profiles').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data as Record<string, unknown> | null;
    };

    beforeAll(async () => {
      fx = await seedTwoTeachers();
      service = fx.service;
      db = new Client({ connectionString: dbUrl ?? undefined, connectionTimeoutMillis: 10_000 });
      await db.connect();

      const seeded = await createRlsUser(service, 'student', `anon-${T}`, {
        first_name: person.first,
        last_name: person.last,
        full_name: person.full,
        phone: person.phone,
        parent_name: person.parentName,
        parent_email: person.parentEmail,
      });
      student = { ...seeded, client: await signInAs(seeded.email, seeded.password) };
      await service.from('profiles').update({ invite_email: seeded.email }).eq('id', student.id);

      const quote = `${person.full} (${student.email}, tel. ${person.phoneInText}) i mama ${person.parentName}, ${person.parentEmail}`;
      lessonId = await seedRow(service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: student.id,
        title: `Lekcja z ${person.first}`,
        notes: `Notatka: ${quote}. ${person.first.toUpperCase()} ćwiczy barré.`,
        summary: `Podsumowanie dla ${person.first}`,
        scheduled_at: daysAgo(40),
      });
      // A second write, so history and audit hold an "old" copy as well.
      await service
        .from('lessons')
        .update({ notes: `Notatka: ${quote}.` })
        .eq('id', lessonId);
      await seedRow(service, 'lesson_transcripts', {
        lesson_id: lessonId,
        source: 'paste',
        body: `Nauczyciel: Cześć ${person.first}! ${person.last} gra Wonderwall.`,
        summary: `Rozmowa z ${person.full}`,
        share_link: 'https://example.invalid/share/1',
        external_id: `ext-${T}`,
        draft: { notes: `Dla ${person.first}`, items: [`${person.last} — akordy`] },
        created_by: fx.teacherA.id,
      });
      const songId = await fx.seedSong(`anon-${T}`);
      await seedRow(service, 'lesson_songs', {
        lesson_id: lessonId,
        song_id: songId,
        notes: `${person.first} zna zwrotkę`,
      });
      await seedRow(service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: student.id,
        title: `Zadanie dla ${person.first}`,
        description: `Opis ${person.full}`,
        status: 'not_started',
      });
      await seedRow(service, 'package_purchases', {
        teacher_id: fx.teacherA.id,
        student_id: student.id,
        description: `Pakiet 5 lekcji — ${person.full}`,
        lesson_count: 5,
        amount_cents: 50_000,
        currency: 'PLN',
        invoice_number: `FV/${T}`,
      });
      const conversationId = await seedRow(service, 'ai_conversations', {
        profile_id: student.id,
        model_id: 'test-model',
        context_type: 'general',
        title: `Czat ${person.first}`,
      });
      await seedRow(service, 'ai_messages', {
        conversation_id: conversationId,
        role: 'user',
        content: `Jestem ${person.full}`,
      });
      await seedRow(service, 'user_preferences', { profile_id: student.id, goals: ['songs'] });
      const { error: noteErr } = await service
        .from('student_private_notes')
        .insert({ profile_id: student.id, notes: `Prywatnie: ${person.full}` });
      if (noteErr) throw new Error(noteErr.message);
      await seedRow(service, 'user_history', {
        profile_id: student.id,
        change_type: 'updated',
        new_data: { full_name: person.full, email: student.email },
      });
    }, 60_000);

    afterAll(async () => {
      const failures: string[] = [];
      if (student) {
        // Still there if the anonymisation did not run (a test failed first).
        const { error } = await service.auth.admin.deleteUser(student.userId);
        if (error && !/not.?found/i.test(error.message))
          failures.push(`student auth: ${error.message}`);
      }
      for (const id of [student?.id, shadowId].filter(Boolean) as string[]) {
        const { error } = await service.from('profiles').delete().eq('id', id);
        if (error) failures.push(`profile ${id}: ${error.message}`);
      }
      if (admin) {
        const { error } = await service.auth.admin.deleteUser(admin.userId);
        if (error) failures.push(`admin auth: ${error.message}`);
      }
      await db?.end();
      await fx?.cleanup();
      if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
    }, 60_000);

    describe('refuses, and changes nothing', () => {
      const expectRefused = async (id: string, reason: string, grace?: number) => {
        const before = await profileOf(id);
        const { data, error } = await rpc(service, id, grace);
        expect(data).toBeNull();
        expect(error?.message).toContain(`anonymize_account: ${reason}`);
        expect(await profileOf(id)).toEqual(before);
      };

      it('a profile without a deletion request', async () => {
        await expectRefused(fx.studentA1.id, 'no_deletion_request');
      });

      it('a request younger than the term', async () => {
        await service
          .from('profiles')
          .update({ deletion_requested_at: daysAgo(1) })
          .eq('id', fx.studentB1.id);
        await expectRefused(fx.studentB1.id, 'grace_period_not_over');
        await service
          .from('profiles')
          .update({ deletion_requested_at: null })
          .eq('id', fx.studentB1.id);
      });

      it('a teacher profile', async () => {
        await service
          .from('profiles')
          .update({ deletion_requested_at: daysAgo(40) })
          .eq('id', fx.teacherA.id);
        await expectRefused(fx.teacherA.id, 'teacher_or_admin');
        await service
          .from('profiles')
          .update({ deletion_requested_at: null })
          .eq('id', fx.teacherA.id);
      });

      it('an admin profile', async () => {
        admin = await createRlsUser(service, 'admin', `anon-${T}`, {
          deletion_requested_at: daysAgo(40),
        });
        await expectRefused(admin.id, 'teacher_or_admin');
      });

      it('a negative term', async () => {
        await expectRefused(student.id, 'invalid_grace_days', -1);
      });

      it.each([
        ['the teacher', () => fx.teacherA.client],
        ['another student', () => fx.studentA1.client],
        ['the person themself', () => student.client],
        [
          'anonymous',
          () => {
            const env = readRlsEnv();
            if (!env) throw new Error('no RLS env');
            return createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
          },
        ],
      ])('a call as %s (not service_role)', async (_who, client) => {
        await service
          .from('profiles')
          .update({ deletion_requested_at: daysAgo(40) })
          .eq('id', student.id);
        const before = await profileOf(student.id);
        const { error } = await rpc(client(), student.id);
        expect(error?.code).toBe('42501');
        expect(await profileOf(student.id)).toEqual(before);
      });
    });

    describe('anonymises a student whose term has passed', () => {
      let result: Record<string, unknown>;

      beforeAll(async () => {
        await service
          .from('profiles')
          .update({ deletion_requested_at: daysAgo(31) })
          .eq('id', student.id);
        const { data, error } = await rpc(service, student.id);
        if (error) throw new Error(`anonymize_account failed: ${error.message}`);
        result = data as Record<string, unknown>;
      }, 60_000);

      it('reports what it did', () => {
        expect(result).toMatchObject({
          profile_id: student.id,
          status: 'anonymized',
          changed: true,
          auth_user_deleted: true,
        });
        expect(result.counts).toMatchObject({
          lessons: 1,
          lesson_transcripts: 1,
          assignments: 1,
          package_purchases: 1,
          ai_conversations: 1,
          user_history: 1,
        });
      });

      it('leaves no name, e-mail or phone in any text or jsonb column, audit and history included', async () => {
        const values = [
          student.email,
          person.first,
          person.last,
          person.parentName,
          person.parentEmail,
          person.phone,
          person.phoneInText,
        ];
        expect(await columnsContaining(db, values)).toEqual([]);
        // The search itself works: it finds a student who was not anonymised.
        expect(await columnsContaining(db, [fx.studentA1.email])).toEqual(
          expect.arrayContaining(['profiles.email', 'auth.users.email'])
        );
      }, 120_000);

      it('keeps lesson notes and the transcript, with the names replaced', async () => {
        const { data: lesson } = await service
          .from('lessons')
          .select('title, notes, summary')
          .eq('id', lessonId)
          .single();
        expect(lesson?.title).toBe('Lekcja');
        expect(lesson?.notes).toBe(
          'Notatka: [uczeń] ([uczeń], tel. [uczeń]) i mama [rodzic], [rodzic].'
        );
        expect(lesson?.summary).toBe('Podsumowanie dla [uczeń]');
        const { data: transcript } = await service
          .from('lesson_transcripts')
          .select('body, summary, draft, share_link, external_id')
          .eq('lesson_id', lessonId)
          .single();
        expect(transcript).toEqual({
          body: 'Nauczyciel: Cześć [uczeń]! [uczeń] gra Wonderwall.',
          summary: 'Rozmowa z [uczeń]',
          draft: { notes: 'Dla [uczeń]', items: ['[uczeń] — akordy'] },
          share_link: null,
          external_id: null,
        });
      });

      it('keeps lessons and purchases with their numbers', async () => {
        const { count } = await service
          .from('lessons')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', student.id);
        expect(count).toBe(1);
        const { data: purchases } = await service
          .from('package_purchases')
          .select('amount_cents, lesson_count, invoice_number, description')
          .eq('student_id', student.id);
        expect(purchases).toEqual([
          {
            amount_cents: 50_000,
            lesson_count: 5,
            invoice_number: `FV/${T}`,
            description: 'Pakiet',
          },
        ]);
      });

      it('keeps the profile id without identity or login, and deletes the auth account', async () => {
        expect(await profileOf(student.id)).toMatchObject({
          full_name: 'Usunięty użytkownik',
          first_name: null,
          last_name: null,
          phone: null,
          parent_name: null,
          parent_email: null,
          invite_email: null,
          user_id: null,
          is_shadow: true,
          is_active: false,
          email: `deleted-${student.id}@anonymized.invalid`,
        });
        const { data } = await service.auth.admin.getUserById(student.userId);
        expect(data.user).toBeNull();
      });

      it('ends the teacher link and deletes the personal rows', async () => {
        const { data: links } = await service
          .from('teacher_student_links')
          .select('ended_at')
          .eq('student_id', student.id);
        expect(links?.length).toBeGreaterThan(0);
        expect(links?.every((l) => l.ended_at !== null)).toBe(true);
        for (const table of [
          'ai_conversations',
          'user_preferences',
          'student_private_notes',
          'user_roles',
        ]) {
          const { count } = await service
            .from(table)
            .select('profile_id', { count: 'exact', head: true })
            .eq('profile_id', student.id);
          expect({ table, count }).toEqual({ table, count: 0 });
        }
      });

      it('a second call changes nothing and says so', async () => {
        const before = await profileOf(student.id);
        const { data, error } = await rpc(service, student.id);
        expect(error).toBeNull();
        expect(data).toMatchObject({ status: 'already_anonymized', changed: false });
        expect(await profileOf(student.id)).toEqual(before);
      });

      it("leaves the teacher's other student and another teacher's student alone", async () => {
        for (const other of [fx.studentA1, fx.studentB1]) {
          expect(await profileOf(other.id)).toMatchObject({
            user_id: other.userId,
            is_active: true,
            deleted_at: null,
          });
          const { data: auth } = await service.auth.admin.getUserById(other.userId);
          expect(auth.user?.id).toBe(other.userId);
        }
        const { data: lessons } = await service
          .from('lessons')
          .select('title')
          .in('id', [fx.lessonA.id, fx.lessonB.id]);
        expect(lessons?.map((l) => l.title)).toEqual(['RLS fixture lesson', 'RLS fixture lesson']);
        const { data: link } = await service
          .from('teacher_student_links')
          .select('ended_at')
          .eq('student_id', fx.studentA1.id)
          .eq('teacher_id', fx.teacherA.id);
        expect(link?.every((l) => l.ended_at === null)).toBe(true);
      });
    });

    describe('edge cases: shadow profile, short name, substrings, metacharacters, no parent', () => {
      it('anonymises a profile without an auth account and replaces only whole words', async () => {
        shadowId = await seedRow(service, 'profiles', {
          is_shadow: true,
          is_student: true,
          is_development: true,
          first_name: 'Al',
          last_name: 'Wąs.*(x)',
          full_name: 'Al Wąs.*(x)',
          deletion_requested_at: daysAgo(31),
        });
        const shadowLesson = await seedRow(service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: shadowId,
          scheduled_at: daysAgo(35),
          notes: 'Al Wąs.*(x) gra. Albert i Alicja, Wąsik, WĄS.*(X)! Wąs.*(x)y, KotWąs.*(x), Al.',
        });
        const { data, error } = await rpc(service, shadowId);
        expect(error).toBeNull();
        expect(data).toMatchObject({ status: 'anonymized', auth_user_deleted: false });
        const { data: lesson } = await service
          .from('lessons')
          .select('notes')
          .eq('id', shadowLesson)
          .single();
        // 'Al' is under the 3-character threshold and stays; the rest is
        // literal (no regex), case-insensitive with Polish letters, whole word.
        expect(lesson?.notes).toBe(
          '[uczeń] gra. Albert i Alicja, Wąsik, [uczeń]! Wąs.*(x)y, KotWąs.*(x), Al.'
        );
        expect(await profileOf(shadowId)).toMatchObject({
          full_name: 'Usunięty użytkownik',
          user_id: null,
        });
      });
    });
  }
);
