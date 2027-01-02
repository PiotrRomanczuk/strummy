/**
 * `public.anonymize_account` (migration 20261223170000, OpenProject #1882):
 * a student's deletion request carried out as an anonymisation.
 *
 * The main student gets a row in every table the function touches, each
 * quoting the student's names, e-mail and phone and the parent's name: past
 * and future lessons, a transcript, a lesson song, an assignment, a purchase,
 * credit, repertoire, a song request, practice, theory-course progress and a
 * question, files, logs, sign-in records, their own AI chat, the teacher's AI
 * chat, generation and workflow run about them, and other people's
 * notifications (delivered, and a pending e-mail). Afterwards EVERY text/jsonb
 * column of those tables, and the auth server's log, is searched for the
 * values. Refusals run first, while every fixture is still intact.
 *
 * A second student (the "neighbours" block) has a parent with an account of
 * their own, a sibling and a neighbour whose e-mail contains the student's:
 * none of theirs may change.
 *
 * ## Running this suite
 * Needs the RLS env AND RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`): the
 * search by value and the auth schema are not reachable through PostgREST.
 * The direct connection reads, holds one row lock for the rollback test and
 * calls the auth hook; it writes only inside one transaction that it rolls
 * back (the sign-up test with the anonymisation trigger switched off).
 * Everything else written goes through the service client and is deleted by
 * id in afterAll, also when a test fails.
 *
 * The main student also changed the address of their auth account, so the
 * account's current address differs from the profile's.
 */

import { randomInt, randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';

import { readRlsDbUrl } from '../catalog';
import {
  createRlsUser,
  isRlsTestEnvAvailable,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedRow,
  seedTwoTeachers,
  signInAs,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';

const dbUrl = readRlsDbUrl();
const enabled = isRlsTestEnvAvailable() && dbUrl !== null;
const describeWithDb = enabled ? describe : describe.skip;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
const letters = (n: number) =>
  Array.from({ length: n }, () => String.fromCharCode(97 + randomInt(26))).join('');

type Row = Record<string, unknown>;
type Created = Omit<SeededUser, 'client'>;

/** Tables whose every text/jsonb column must be free of the person's values afterwards. */
const SEARCHED_TABLES = [
  'profiles',
  'lessons',
  'lesson_transcripts',
  'lesson_songs',
  'assignments',
  'package_purchases',
  'lesson_credit_entries',
  'student_repertoire',
  'song_requests',
  'practice_sessions',
  'theoretical_lesson_questions',
  'drive_files',
  'ai_conversations',
  'ai_messages',
  'ai_generations',
  'ai_workflow_runs',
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
  const count = async (sql: string) => (await db.query<{ n: number }>(sql, [needles])).rows[0].n;
  for (const { t, c } of rows) {
    const n = await count(
      `select count(*)::int as n from public.${t}
        where exists (select 1 from unnest($1::text[]) v where strpos(lower(${c}::text), v) > 0)`
    );
    if (n > 0) hits.push(`${t}.${c}`);
  }
  if ((await count(`select count(*)::int as n from auth.users where lower(email) = any($1)`)) > 0)
    hits.push('auth.users.email');
  const gotrue = await count(
    `select count(*)::int as n from auth.audit_log_entries
      where created_at > now() - interval '1 day'
        and exists (select 1 from unnest($1::text[]) v where strpos(lower(payload::text), v) > 0)`
  );
  if (gotrue > 0) hits.push('auth.audit_log_entries.payload');
  return hits;
}

/** The auth server's log entries whose actor or subject is this account. */
async function gotrueEntries(db: Client, userId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    `select count(*)::int as n from auth.audit_log_entries
      where created_at > now() - interval '1 day'
        and (payload->>'actor_id' = $1 or payload->'traits'->>'user_id' = $1)`,
    [userId]
  );
  return rows[0].n;
}

describeWithDb(
  enabled ? 'anonymize_account' : 'anonymize_account — RLS env or RLS_TEST_DB_URL unset',
  () => {
    let fx: TwoTeacherFixture;
    let service: SupabaseClient;
    let db: Client;
    let student: SeededUser;
    const accounts: string[] = []; // auth ids deleted in afterAll
    const profiles: string[] = []; // profile ids deleted in afterAll (no account left)
    const looseRows: Array<[string, string]> = []; // rows with no FK to cascade from
    let courseId: string | null = null;
    const ids: Record<string, string> = {};
    const T = letters(6);
    const person = {
      first: `Żaneta${T}`,
      last: `Kowalska${T}`,
      full: `Żaneta${T} Kowalska${T}`,
      phone: `+48 6${randomInt(10_000_000, 99_999_999)}`,
      phoneInText: '',
      parentName: `Bożena${T} Nowak${T}`,
      parentEmail: `parent-${T}@guitarcrm.local`,
      // The auth account's address after the student changed it.
      newEmail: `anon-new-${T}@${RLS_EMAIL_DOMAIN}`,
    };
    // The phone as a teacher would type it in a note: dashes, no country code.
    const digits = person.phone.replace(/\D/g, '').slice(-9);
    person.phoneInText = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;

    const rpc = (client: SupabaseClient, id: string) =>
      client.rpc('anonymize_account', { p_profile_id: id });

    const profileOf = async (id: string) => {
      const { data, error } = await service.from('profiles').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data as Row | null;
    };
    const one = async (table: string, id: string, columns = '*') => {
      const { data, error } = await service.from(table).select(columns).eq('id', id).maybeSingle();
      if (error) throw new Error(`${table}: ${error.message}`);
      return data as Row | null;
    };
    const seed = (key: string, table: string, values: Row) =>
      seedRow(service, table, values).then((id) => (ids[key] = id));
    const loose = async (table: string, values: Row) => {
      const id = await seedRow(service, table, values);
      looseRows.push([table, id]);
      return id;
    };
    const setRequest = (id: string, at: string | null) =>
      service.from('profiles').update({ deletion_requested_at: at }).eq('id', id);
    /** An account with a chosen address (createRlsUser picks its own). */
    const createWithEmail = async (email: string, overrides: Row): Promise<Created> => {
      const { data, error } = await service.auth.admin.createUser({
        email,
        password: RLS_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: rlsUserMetadata(),
      });
      if (error || !data.user) throw new Error(`createUser(${email}): ${error?.message}`);
      accounts.push(data.user.id);
      const { data: p, error: pErr } = await service
        .from('profiles')
        .update({ is_development: true, ...overrides })
        .eq('user_id', data.user.id)
        .select('id')
        .single();
      if (pErr || !p) throw new Error(`profile of ${email}: ${pErr?.message}`);
      return {
        id: (p as { id: string }).id,
        userId: data.user.id,
        email,
        password: RLS_TEST_PASSWORD,
      };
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
      accounts.push(seeded.userId);
      profiles.push(seeded.id);
      student = { ...seeded, client: await signInAs(seeded.email, seeded.password) };
      // The student changes the address of their sign-in account; the profile
      // keeps the old one.
      const { error: moveErr } = await service.auth.admin.updateUserById(seeded.userId, {
        email: person.newEmail,
        email_confirm: true,
      });
      if (moveErr) throw new Error(`change auth e-mail: ${moveErr.message}`);
      await service.from('profiles').update({ invite_email: seeded.email }).eq('id', student.id);
      const teacher = fx.teacherA.id;
      const quote = `${person.full} (${student.email}, tel. ${person.phoneInText}) i mama ${person.parentName}, ${person.parentEmail}`;

      await seed('lesson', 'lessons', {
        teacher_id: teacher,
        student_id: student.id,
        title: `Lekcja z ${person.first}`,
        notes: `Notatka: ${quote}. ${person.first.toUpperCase()} ćwiczy barré.`,
        summary: `Podsumowanie dla ${person.first}`,
        scheduled_at: daysAgo(40),
        status: 'COMPLETED',
      });
      // A second write, so history and audit hold an "old" copy as well.
      await service
        .from('lessons')
        .update({ notes: `Notatka: ${quote}.` })
        .eq('id', ids.lesson);
      await seed('future', 'lessons', {
        teacher_id: teacher,
        student_id: student.id,
        title: `Następna z ${person.first}`,
        scheduled_at: daysAgo(-7),
        status: 'SCHEDULED',
      });
      await seedRow(service, 'lesson_transcripts', {
        lesson_id: ids.lesson,
        source: 'paste',
        body: `Nauczyciel: Cześć ${person.first}! ${person.last} gra Wonderwall.`,
        summary: `Rozmowa z ${person.full}`,
        share_link: 'https://example.invalid/share/1',
        external_id: `ext-${T}`,
        draft: { notes: `Dla ${person.first}`, items: [`${person.last} — akordy`] },
        created_by: teacher,
      });
      const songId = await fx.seedSong(`anon-${T}`);
      await seedRow(service, 'lesson_songs', {
        lesson_id: ids.lesson,
        song_id: songId,
        notes: `${person.first} zna zwrotkę`,
      });
      await seed('assignment', 'assignments', {
        teacher_id: teacher,
        student_id: student.id,
        title: `Zadanie dla ${person.first}`,
        description: `Opis ${person.full}`,
        checklist: [{ id: 'c1', text: `${person.first}: zwrotka`, done: false }],
        status: 'not_started',
      });
      await seed('purchase', 'package_purchases', {
        teacher_id: teacher,
        student_id: student.id,
        description: `Pakiet 5 lekcji — ${person.full}`,
        lesson_count: 5,
        amount_cents: 50_000,
        currency: 'PLN',
        invoice_number: `FV/${T}`,
      });
      await seed('credit', 'lesson_credit_entries', {
        teacher_id: teacher,
        student_id: student.id,
        delta: 1,
        reason: 'manual',
        note: `Gratis dla ${person.first}, nowy adres ${person.newEmail}`,
      });
      // The lesson song already put the song into the repertoire (trigger).
      const { error: repErr } = await service.from('student_repertoire').upsert(
        {
          student_id: student.id,
          song_id: songId,
          student_notes: `Lubię to — ${person.first}`,
          teacher_notes: `${person.first} gra czysto`,
          goal_text: `Cel ${person.full}`,
        },
        { onConflict: 'student_id,song_id' }
      );
      if (repErr) throw new Error(`repertoire: ${repErr.message}`);
      await seed('request', 'song_requests', {
        student_id: student.id,
        title: 'Wonderwall',
        notes: `Proszę — ${person.full}`,
        url: 'https://example.invalid/song',
        review_notes: `Dobry wybór, ${person.first}`,
      });
      await seedRow(service, 'practice_sessions', {
        student_id: student.id,
        duration_minutes: 20,
        notes: `${person.first} ćwiczyła`,
      });
      // Theory course: progress goes, the question and the answer stay.
      courseId = await seedRow(service, 'theoretical_courses', {
        title: `Kurs ${T}`,
        created_by: teacher,
      });
      const chapter = await seedRow(service, 'theoretical_lessons', {
        course_id: courseId,
        title: `Rozdział ${T}`,
      });
      await seedRow(service, 'theoretical_lesson_progress', {
        lesson_id: chapter,
        profile_id: student.id,
      });
      await seed('question', 'theoretical_lesson_questions', {
        lesson_id: chapter,
        profile_id: student.id,
        body: `Jestem ${person.first}, co to septyma?`,
        answer: `${person.first}, to czwarty dźwięk akordu.`,
        answered_by: teacher,
        answered_at: new Date().toISOString(),
      });
      // Files: the lesson's recording stays, the profile's own file goes.
      ids.recording = await loose('drive_files', {
        entity_type: 'lesson',
        entity_id: ids.lesson,
        google_drive_file_id: `anon-${T}-rec`,
        file_type: 'audio',
        filename: `Nagranie ${person.full}.mp3`,
        mime_type: 'audio/mpeg',
        metadata: { student: person.full },
      });
      ids.profileFile = await loose('drive_files', {
        entity_type: 'profile',
        entity_id: student.id,
        google_drive_file_id: `anon-${T}-doc`,
        file_type: 'document',
        filename: `Zgoda ${person.full}.pdf`,
        mime_type: 'application/pdf',
      });
      await loose('system_logs', {
        level: 'info',
        prefix: 'test:anonymize',
        message: `signed in ${student.email}`,
        profile_id: student.id,
        context: { name: person.full },
      });
      for (const user_id of [student.userId, student.id]) {
        await loose('auth_events', {
          event_type: 'signin_succeeded',
          success: true,
          user_id,
          user_email: student.email,
          metadata: { name: person.full },
        });
      }
      // A record under the new address only (no account id on it).
      await loose('auth_events', {
        event_type: 'password_reset_requested',
        success: true,
        user_email: person.newEmail,
      });
      // The student's own AI chat goes; the teacher's AI work about them stays.
      const own = await seedRow(service, 'ai_conversations', {
        profile_id: student.id,
        model_id: 'test-model',
        context_type: 'general',
        title: `Czat ${person.first}`,
      });
      await seedRow(service, 'ai_messages', {
        conversation_id: own,
        role: 'user',
        content: `Jestem ${person.full}`,
      });
      await seed('teacherChat', 'ai_conversations', {
        profile_id: teacher,
        model_id: 'test-model',
        context_type: 'student',
        context_id: student.id,
        title: `O ${person.full}`,
      });
      await seed('teacherMessage', 'ai_messages', {
        conversation_id: ids.teacherChat,
        role: 'user',
        content: `${person.first} i mama ${person.parentName} — plan?`,
      });
      await seed('teacherGeneration', 'ai_generations', {
        profile_id: teacher,
        generation_type: 'lesson_notes',
        context_entity_type: 'lesson',
        context_entity_id: ids.lesson,
        input_params: { studentName: person.full },
        output_content: `Notatki: ${person.first} gra barré.`,
      });
      await seed('workflow', 'ai_workflow_runs', {
        workflow_type: 'post-lesson',
        lesson_id: ids.lesson,
        current_step: 'draft',
        created_by: teacher,
        input: { student: person.full },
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
      // Other people's notifications about the student.
      await seed('teacherNotice', 'in_app_notifications', {
        profile_id: teacher,
        notification_type: 'lesson_recap',
        title: `${person.full}: lekcja zakończona`,
        body: `Lekcja z ${person.first} zapisana`,
        entity_type: 'lesson',
        entity_id: ids.lesson,
      });
      await seed('teacherMail', 'notification_log', {
        notification_type: 'lesson_recap',
        recipient_profile_id: teacher,
        recipient_email: fx.teacherA.email,
        status: 'sent',
        subject: `Podsumowanie: ${person.full}`,
        template_data: { studentName: person.full },
        entity_type: 'lesson',
        entity_id: ids.lesson,
      });
      await seed('pendingMail', 'notification_queue', {
        notification_type: 'lesson_reminder_24h',
        recipient_profile_id: teacher,
        template_data: { studentName: person.full },
        entity_type: 'lesson',
        entity_id: ids.future,
        scheduled_for: daysAgo(-6),
      });
      await seedRow(service, 'in_app_notifications', {
        profile_id: student.id,
        notification_type: 'lesson_recap',
        title: `Cześć ${person.first}`,
        body: 'Twoja lekcja',
      });
      // The same teacher's notification and pending e-mail about ANOTHER student.
      ids.otherNotice = await loose('in_app_notifications', {
        profile_id: teacher,
        notification_type: 'lesson_recap',
        title: `Inny uczeń ${T}: lekcja zakończona`,
        body: 'Lekcja zapisana',
        entity_type: 'lesson',
        entity_id: fx.lessonA.id,
      });
      ids.otherMail = await loose('notification_queue', {
        notification_type: 'lesson_reminder_24h',
        recipient_profile_id: teacher,
        template_data: { studentName: `Inny ${T}` },
        entity_type: 'lesson',
        entity_id: fx.lessonA.id,
        scheduled_for: daysAgo(-6),
      });
    }, 120_000);

    afterAll(async () => {
      const failures: string[] = [];
      for (const [table, id] of looseRows) {
        const { error } = await service.from(table).delete().eq('id', id);
        if (error) failures.push(`${table} ${id}: ${error.message}`);
      }
      for (const id of accounts) {
        // Gone already when the anonymisation ran.
        const { error } = await service.auth.admin.deleteUser(id);
        if (error && !/not.?found/i.test(error.message))
          failures.push(`auth ${id}: ${error.message}`);
      }
      if (profiles.length) {
        const { error } = await service.from('profiles').delete().in('id', profiles);
        if (error) failures.push(`profiles: ${error.message}`);
      }
      if (courseId) {
        const { error } = await service.from('theoretical_courses').delete().eq('id', courseId);
        if (error) failures.push(`course: ${error.message}`);
      }
      await db?.end().catch((error: Error) => failures.push(`connection: ${error.message}`));
      await fx?.cleanup().catch((error: Error) => failures.push(error.message));
      if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
    }, 60_000);

    describe('refuses, and changes nothing', () => {
      const expectRefused = async (id: string, reason: string) => {
        const before = await profileOf(id);
        const { data, error } = await rpc(service, id);
        expect(data).toBeNull();
        expect(error?.message).toContain(`anonymize_account: ${reason}`);
        expect(await profileOf(id)).toEqual(before);
      };
      const anon = () => {
        const env = readRlsEnv();
        if (!env) throw new Error('no RLS env');
        return createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
      };

      it('a profile without a deletion request', async () => {
        await expectRefused(fx.studentA1.id, 'no_deletion_request');
      });

      it.each([1, 29])('a request %i day(s) old: the term is fixed at 30 days', async (days) => {
        await setRequest(fx.studentB1.id, daysAgo(days));
        await expectRefused(fx.studentB1.id, 'grace_period_not_over');
        await setRequest(fx.studentB1.id, null);
      });

      it('a teacher profile', async () => {
        await setRequest(fx.teacherA.id, daysAgo(40));
        await expectRefused(fx.teacherA.id, 'teacher_or_admin');
        await setRequest(fx.teacherA.id, null);
      });

      it('a student whose teacher role is held only in user_roles', async () => {
        await setRequest(fx.studentB1.id, daysAgo(40));
        const roleId = await seedRow(service, 'user_roles', {
          profile_id: fx.studentB1.id,
          role: 'teacher',
        });
        try {
          await expectRefused(fx.studentB1.id, 'teacher_or_admin');
        } finally {
          await service.from('user_roles').delete().eq('id', roleId);
          await setRequest(fx.studentB1.id, null);
        }
      });

      it('an admin profile', async () => {
        const admin = await createRlsUser(service, 'admin', `anon-${T}`, {
          deletion_requested_at: daysAgo(40),
        });
        accounts.push(admin.userId);
        await expectRefused(admin.id, 'teacher_or_admin');
      });

      it.each([
        ['the teacher', () => fx.teacherA.client],
        ['another student', () => fx.studentA1.client],
        ['the person themself', () => student.client],
        ['anonymous', anon],
      ])('a call as %s (not service_role)', async (_who, client) => {
        await setRequest(student.id, daysAgo(40));
        const before = await profileOf(student.id);
        const { error } = await rpc(client(), student.id);
        expect(error?.code).toBe('42501');
        expect(await profileOf(student.id)).toEqual(before);
      });

      const helpers: Array<[string, Row]> = [
        ['anonymize_name_pattern', { p_term: person.first }],
        ['anonymize_phone_pattern', { p_phone: person.phone }],
        ['anonymize_patterns', { p_own: [person.first], p_parent: [], p_phone: null }],
        ['anonymize_scrub_text', { p_text: 'x', p_patterns: [], p_replacements: [] }],
        ['anonymize_scrub_jsonb', { p_value: {}, p_patterns: [], p_replacements: [] }],
        ['anonymized_profile_email', { p_profile_id: randomUUID() }],
        ['is_anonymized_profile_email', { p_email: 'x' }],
      ];
      it.each(
        helpers.flatMap(([fn, args]) => [
          [fn, 'authenticated', args],
          [fn, 'anon', args],
        ])
      )('%s cannot be called as %s', async (fn, who, args) => {
        const client = who === 'anon' ? anon() : fx.teacherA.client;
        const { error } = await client.rpc(fn as string, args as Row);
        expect(error?.code).toBe('42501');
      });

      it('a failure midway leaves everything as it was (one transaction)', async () => {
        await setRequest(student.id, daysAgo(40));
        const snapshot = async () => ({
          profile: await profileOf(student.id),
          lesson: await one('lessons', ids.lesson, 'title, notes'),
          future: await one('lessons', ids.future, 'status'),
          purchase: await one('package_purchases', ids.purchase, 'description'),
          notice: await one('in_app_notifications', ids.teacherNotice, 'title'),
          mail: await one('notification_queue', ids.pendingMail, 'status'),
          question: await one('theoretical_lesson_questions', ids.question, 'body'),
        });
        const before = await snapshot();
        // Hold the auth account's row: the function reaches it near its end,
        // after every other step, and gives up on the lock.
        const holder = new Client({ connectionString: dbUrl ?? undefined });
        await holder.connect();
        try {
          await holder.query('begin');
          await holder.query('select 1 from auth.users where id = $1 for update', [student.userId]);
          await db.query(`set lock_timeout = '2s'`);
          await expect(
            db.query('select public.anonymize_account($1)', [student.id])
          ).rejects.toMatchObject({ code: '55P03' });
        } finally {
          await db.query('reset lock_timeout');
          await holder.query('rollback');
          await holder.end();
        }
        expect(await snapshot()).toEqual(before);
        const { data } = await service.auth.admin.getUserById(student.userId);
        expect(data.user?.id).toBe(student.userId);
      });
    });

    describe('anonymises a student whose term has passed', () => {
      let result: Row;
      let elapsedMs = 0;
      let calledAt = '';
      const others: Record<string, Row | null> = {};

      beforeAll(async () => {
        await setRequest(student.id, daysAgo(31));
        others.notice = await one('in_app_notifications', ids.otherNotice);
        others.mail = await one('notification_queue', ids.otherMail);
        calledAt = (await db.query<{ t: string }>('select now()::text as t')).rows[0].t;
        const started = Date.now();
        const { data, error } = await rpc(service, student.id);
        elapsedMs = Date.now() - started;
        if (error) throw new Error(`anonymize_account failed: ${error.message}`);
        result = data as Row;
      }, 60_000);

      it('finishes well inside the API time limit', () => {
        expect(elapsedMs).toBeLessThan(8_000);
      });

      it('reports what it did and which copies live outside the database', () => {
        expect(result).toMatchObject({
          profile_id: student.id,
          status: 'anonymized',
          changed: true,
          auth_user_deleted: true,
          lessons_cancelled: 1,
          external_copies: {
            avatar_url: null,
            calendar_event_ids: [],
            transcript_external_ids: [`ext-${T}`],
            drive_file_ids: [`anon-${T}-doc`],
          },
        });
        expect(result.counts).toMatchObject({
          lessons: 2,
          lesson_transcripts: 1,
          assignments: 1,
          package_purchases: 1,
          lesson_credit_entries: 1,
          student_repertoire: 1,
          song_requests: 1,
          practice_sessions: 1,
          theoretical_lesson_questions: 1,
          theoretical_lesson_progress: 1,
          drive_files: 1,
          drive_files_deleted: 1,
          ai_conversations: 1,
          ai_conversations_others: 1,
          ai_messages_others: 1,
          ai_generations_others: 1,
          ai_workflow_runs: 1,
          in_app_notifications_others: 1,
          notification_log_others: 1,
          notification_queue_cancelled: 1,
          system_logs: 1,
          auth_events: 3,
          user_history: 1,
        });
      });

      it('leaves no name, e-mail or phone in any text or jsonb column, audit, history and the auth log included', async () => {
        const values = [
          student.email,
          person.first,
          person.last,
          person.parentName,
          person.parentEmail,
          person.phone,
          person.phoneInText,
          person.newEmail,
        ];
        expect(await columnsContaining(db, values)).toEqual([]);
        // The search itself works: it finds a student who was not anonymised.
        expect(await columnsContaining(db, [fx.studentA1.email])).toEqual(
          expect.arrayContaining([
            'profiles.email',
            'auth.users.email',
            'auth.audit_log_entries.payload',
          ])
        );
      }, 180_000);

      it('keeps lesson notes, titles and the transcript, with the names replaced', async () => {
        expect(await one('lessons', ids.lesson, 'title, notes, summary')).toEqual({
          title: 'Lekcja z [uczeń]',
          notes: 'Notatka: [uczeń] ([uczeń], tel. [uczeń]) i mama [rodzic], [rodzic].',
          summary: 'Podsumowanie dla [uczeń]',
        });
        const { data: transcript } = await service
          .from('lesson_transcripts')
          .select('body, summary, draft, share_link, external_id')
          .eq('lesson_id', ids.lesson)
          .single();
        expect(transcript).toEqual({
          body: 'Nauczyciel: Cześć [uczeń]! [uczeń] gra Wonderwall.',
          summary: 'Rozmowa z [uczeń]',
          draft: { notes: 'Dla [uczeń]', items: ['[uczeń] — akordy'] },
          share_link: null,
          external_id: null,
        });
      });

      it("keeps the teacher's texts with names replaced and drops the student's own", async () => {
        expect(await one('assignments', ids.assignment, 'title, description, checklist')).toEqual({
          title: 'Zadanie dla [uczeń]',
          description: 'Opis [uczeń]',
          checklist: [{ id: 'c1', text: '[uczeń]: zwrotka', done: false }],
        });
        expect(await one('lesson_credit_entries', ids.credit, 'note')).toEqual({
          note: 'Gratis dla [uczeń], nowy adres [uczeń]',
        });
        const { data: repertoire } = await service
          .from('student_repertoire')
          .select('student_notes, teacher_notes, goal_text')
          .eq('student_id', student.id);
        expect(repertoire).toEqual([
          { student_notes: null, teacher_notes: '[uczeń] gra czysto', goal_text: null },
        ]);
        expect(await one('song_requests', ids.request, 'title, notes, url, review_notes')).toEqual({
          title: 'Wonderwall',
          notes: null,
          url: null,
          review_notes: 'Dobry wybór, [uczeń]',
        });
      });

      it('keeps the theory question and answer without the author; progress is deleted', async () => {
        expect(
          await one('theoretical_lesson_questions', ids.question, 'body, answer, profile_id')
        ).toEqual({
          body: 'Jestem [uczeń], co to septyma?',
          answer: '[uczeń], to czwarty dźwięk akordu.',
          // NOT NULL column: it points at the profile, which is anonymous now.
          profile_id: student.id,
        });
        const { count } = await service
          .from('theoretical_lesson_progress')
          .select('id', { count: 'exact', head: true })
          .eq('profile_id', student.id);
        expect(count).toBe(0);
      });

      it("keeps the teacher's AI chat, generation and workflow run, with names replaced", async () => {
        expect(await one('ai_conversations', ids.teacherChat, 'title, profile_id')).toEqual({
          title: 'O [uczeń]',
          profile_id: fx.teacherA.id,
        });
        expect(await one('ai_messages', ids.teacherMessage, 'content')).toEqual({
          content: '[uczeń] i mama [rodzic] — plan?',
        });
        expect(
          await one('ai_generations', ids.teacherGeneration, 'input_params, output_content')
        ).toEqual({
          input_params: { studentName: '[uczeń]' },
          output_content: 'Notatki: [uczeń] gra barré.',
        });
        expect(await one('ai_workflow_runs', ids.workflow, 'input')).toEqual({
          input: { student: '[uczeń]' },
        });
        const { count } = await service
          .from('ai_conversations')
          .select('id', { count: 'exact', head: true })
          .eq('profile_id', student.id);
        expect(count).toBe(0);
      });

      it('cancels the future lesson without queueing any notification or e-mail', async () => {
        expect(await one('lessons', ids.future, 'status, title')).toEqual({
          status: 'CANCELLED',
          title: 'Następna z [uczeń]',
        });
        const { data: queued } = await service
          .from('notification_queue')
          .select('status, recipient_profile_id')
          .in('entity_id', [ids.lesson, ids.future]);
        expect(queued).toEqual([{ status: 'cancelled', recipient_profile_id: fx.teacherA.id }]);
        const { data: inApp } = await service
          .from('in_app_notifications')
          .select('id')
          .eq('entity_id', ids.future);
        expect(inApp).toEqual([]);
      });

      it("keeps other people's delivered notifications with names replaced; the pending e-mail is cancelled", async () => {
        expect(await one('in_app_notifications', ids.teacherNotice, 'title, body')).toEqual({
          title: '[uczeń]: lekcja zakończona',
          body: 'Lekcja z [uczeń] zapisana',
        });
        expect(await one('notification_log', ids.teacherMail, 'subject, template_data')).toEqual({
          subject: 'Podsumowanie: [uczeń]',
          template_data: { studentName: '[uczeń]' },
        });
        expect(await one('notification_queue', ids.pendingMail, 'status, template_data')).toEqual({
          status: 'cancelled',
          template_data: { studentName: '[uczeń]' },
        });
      });

      it("leaves the same teacher's notification and pending e-mail about another student", async () => {
        expect(await one('in_app_notifications', ids.otherNotice)).toEqual(others.notice);
        expect(await one('notification_queue', ids.otherMail)).toEqual(others.mail);
        expect(others.mail).toMatchObject({ status: 'pending' });
      });

      it('queues nothing new for the people involved while it runs', async () => {
        const people = [
          fx.teacherA.id,
          fx.teacherB.id,
          student.id,
          fx.studentA1.id,
          fx.studentB1.id,
        ];
        const count = async (table: string, column: string) =>
          (
            await db.query<{ n: number }>(
              `select count(*)::int as n from public.${table}
                where created_at >= $1::timestamptz and ${column} = any($2::uuid[])`,
              [calledAt, people]
            )
          ).rows[0].n;
        expect(await count('notification_queue', 'recipient_profile_id')).toBe(0);
        expect(await count('in_app_notifications', 'profile_id')).toBe(0);
      });

      it("keeps the lesson recording with its name replaced; deletes the profile's own file", async () => {
        expect(await one('drive_files', ids.recording, 'filename, metadata')).toEqual({
          filename: 'Nagranie [uczeń].mp3',
          metadata: { student: '[uczeń]' },
        });
        expect(await one('drive_files', ids.profileFile)).toBeNull();
      });

      it('keeps lessons and purchases with their numbers', async () => {
        const { count } = await service
          .from('lessons')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', student.id);
        expect(count).toBe(2);
        expect(
          await one(
            'package_purchases',
            ids.purchase,
            'amount_cents, lesson_count, invoice_number, description'
          )
        ).toEqual({
          amount_cents: 50_000,
          lesson_count: 5,
          invoice_number: `FV/${T}`,
          description: 'Pakiet 5 lekcji — [uczeń]',
        });
      });

      it('keeps the profile id without identity or login, and deletes the auth account and its log', async () => {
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
        expect(await gotrueEntries(db, student.userId)).toBe(0);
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
          'in_app_notifications',
          'system_logs',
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

      describe('the anonymised profile stays closed, also for the service role', () => {
        const refused = async (values: () => Row) => {
          const before = await profileOf(student.id);
          const { error } = await service.from('profiles').update(values()).eq('id', student.id);
          expect(error?.code).toBe('AN409');
          expect(error?.message).toContain('profile_anonymized');
          expect(await profileOf(student.id)).toEqual(before);
        };

        it.each([
          [
            'clearing deleted_at (what an admin "reactivate" sends)',
            () => ({ is_active: true, deleted_at: null }),
          ],
          [
            'setting invite_email',
            () => ({ invite_email: `anon-reopen-${T}@${RLS_EMAIL_DOMAIN}` }),
          ],
          ['setting user_id', () => ({ user_id: fx.studentA1.userId })],
          ['changing the e-mail', () => ({ email: `anon-reopen-${T}@${RLS_EMAIL_DOMAIN}` })],
        ])('refuses %s', async (_what, values) => {
          await refused(values);
        });

        it('still accepts a new deactivation stamp', async () => {
          const { error } = await service
            .from('profiles')
            .update({ is_active: false, deleted_at: new Date().toISOString() })
            .eq('id', student.id);
          expect(error).toBeNull();
        });
      });

      describe('a new account for the marker address claims nothing', () => {
        const marker = () => `deleted-${student.id}@anonymized.invalid`;

        it('the auth hook refuses it', async () => {
          const { rows } = await db.query<{ r: Row }>(
            'select public.hook_before_user_created($1::jsonb) as r',
            [JSON.stringify({ user: { email: marker() } })]
          );
          expect(rows[0].r).toMatchObject({ error: { http_code: 403 } });
        });

        it('an invitation to it fails and the profile stays unlinked', async () => {
          const { data, error } = await service.auth.admin.inviteUserByEmail(marker(), {
            data: rlsUserMetadata(),
          });
          if (data.user) accounts.push(data.user.id);
          expect(error?.message).toBe(SIGNUP_CLOSED_ERROR);
          expect(await profileOf(student.id)).toMatchObject({ user_id: null, is_shadow: true });
        });

        it('an account made by the service role (no hook) fails instead of taking the profile', async () => {
          const { data, error } = await service.auth.admin.createUser({
            email: marker(),
            password: RLS_TEST_PASSWORD,
            email_confirm: true,
            user_metadata: rlsUserMetadata(),
          });
          if (data.user) accounts.push(data.user.id);
          expect(error).not.toBeNull();
          expect(await profileOf(student.id)).toMatchObject({ user_id: null, is_shadow: true });
        });

        it('the address alone is enough: with deleted_at cleared behind the trigger, the hook and handle_new_user still refuse', async () => {
          await db.query('begin');
          try {
            await db.query(`set local lock_timeout = '5s'`);
            await db.query(
              'alter table public.profiles disable trigger trg_profiles_anonymized_stays_closed'
            );
            await db.query('update public.profiles set deleted_at = null where id = $1', [
              student.id,
            ]);
            const { rows } = await db.query<{ r: Row }>(
              'select public.hook_before_user_created($1::jsonb) as r',
              [JSON.stringify({ user: { email: marker() } })]
            );
            expect(rows[0].r).toMatchObject({ error: { http_code: 403 } });
            await db.query('savepoint signup');
            await expect(
              db.query(
                `insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
                 values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '{}', now(), now())`,
                [randomUUID(), marker()]
              )
            ).rejects.toMatchObject({ code: '23505' });
            await db.query('rollback to savepoint signup');
            const { rows: now } = await db.query<{ user_id: string | null }>(
              'select user_id from public.profiles where id = $1',
              [student.id]
            );
            expect(now[0].user_id).toBeNull();
          } finally {
            await db.query('rollback');
          }
        });
      });
    });

    describe('neighbours: parent with an account, sibling, look-alike address', () => {
      let parent: Created;
      let child: Created; // anonymised
      let sibling: Created;
      let lookAlike: Created;
      const n: Record<string, string> = {};
      const childName = { first: `Oliwia${T}`, last: `Lis${T}` };
      const siblingName = `Kuba${T} Lis${T}`;

      beforeAll(async () => {
        parent = await createRlsUser(service, 'student', `anon-parent-${T}`, {
          full_name: `Ewa${T} Lis${T}`,
          is_parent: true,
        });
        accounts.push(parent.userId);
        child = await createRlsUser(service, 'student', `anon-child-${T}`, {
          first_name: childName.first,
          last_name: childName.last,
          full_name: `${childName.first} ${childName.last}`,
          parent_id: parent.id,
          // The invite went to the parent's address.
          invite_email: parent.email,
        });
        accounts.push(child.userId);
        profiles.push(child.id);
        sibling = await createRlsUser(service, 'student', `anon-sibling-${T}`, {
          full_name: siblingName,
          parent_id: parent.id,
        });
        accounts.push(sibling.userId);
        // Its address contains the child's: 'k' + address.
        lookAlike = await createWithEmail(`k${child.email}`, {
          is_student: true,
          full_name: `Look ${T}`,
        });

        const lesson = await seedRow(service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: child.id,
          title: `Lekcja ${childName.first}`,
          scheduled_at: daysAgo(10),
          status: 'COMPLETED',
        });
        n.parentAboutChild = await seedRow(service, 'in_app_notifications', {
          profile_id: parent.id,
          notification_type: 'lesson_recap',
          title: `${childName.first} miała lekcję`,
          body: `Lekcja ${childName.first} ${childName.last}`,
          entity_type: 'lesson',
          entity_id: lesson,
        });
        n.parentOwn = await seedRow(service, 'in_app_notifications', {
          profile_id: parent.id,
          notification_type: 'milestone_reached',
          title: `Ewa${T}, gratulacje`,
          body: `Lis${T} — kamień milowy`,
        });
        n.parentEvent = await loose('auth_events', {
          event_type: 'signin_succeeded',
          success: true,
          user_id: parent.userId,
          user_email: parent.email,
        });
        n.inviteToParent = await loose('auth_events', {
          event_type: 'invite_sent',
          success: true,
          user_email: parent.email,
        });
        n.lookAlikeEvent = await loose('auth_events', {
          event_type: 'signin_succeeded',
          success: true,
          user_id: lookAlike.userId,
          user_email: lookAlike.email,
        });
        // The child pays for the sibling's package.
        n.paidForSibling = await seedRow(service, 'package_purchases', {
          teacher_id: fx.teacherA.id,
          student_id: sibling.id,
          payer_id: child.id,
          description: `Pakiet ${siblingName}, płaci ${childName.first} ${childName.last}`,
          lesson_count: 4,
          amount_cents: 40_000,
          currency: 'PLN',
        });
        // About the sibling's purchase: the sibling's name shares the child's surname.
        n.purchaseNotice = await loose('in_app_notifications', {
          profile_id: fx.teacherA.id,
          notification_type: 'lesson_recap',
          title: `Pakiet ${siblingName} opłacony`,
          body: 'Zakup zapisany',
          entity_type: 'package_purchase',
          entity_id: n.paidForSibling,
        });
        n.purchaseMail = await loose('notification_queue', {
          notification_type: 'lesson_reminder_24h',
          recipient_profile_id: sibling.id,
          template_data: { studentName: siblingName },
          entity_type: 'package_purchase',
          entity_id: n.paidForSibling,
          scheduled_for: daysAgo(-6),
        });
      }, 60_000);

      it('refuses a profile that is a parent by its flag', async () => {
        await setRequest(parent.id, daysAgo(40));
        const { error } = await rpc(service, parent.id);
        expect(error?.message).toContain('anonymize_account: is_parent');
        await setRequest(parent.id, null);
      });

      it('refuses a profile another profile points at through parent_id', async () => {
        await service.from('profiles').update({ parent_id: lookAlike.id }).eq('id', sibling.id);
        await setRequest(lookAlike.id, daysAgo(40));
        try {
          const { error } = await rpc(service, lookAlike.id);
          expect(error?.message).toContain('anonymize_account: is_parent');
          expect(await profileOf(lookAlike.id)).toMatchObject({ user_id: lookAlike.userId });
        } finally {
          await service.from('profiles').update({ parent_id: parent.id }).eq('id', sibling.id);
          await setRequest(lookAlike.id, null);
        }
      });

      describe('after the child is anonymised', () => {
        const before: Record<string, unknown> = {};

        beforeAll(async () => {
          before.parent = await profileOf(parent.id);
          before.sibling = await profileOf(sibling.id);
          before.lookAlike = await profileOf(lookAlike.id);
          before.parentOwn = await one('in_app_notifications', n.parentOwn);
          before.purchaseNotice = await one('in_app_notifications', n.purchaseNotice);
          before.purchaseMail = await one('notification_queue', n.purchaseMail);
          before.parentLog = await gotrueEntries(db, parent.userId);
          before.lookAlikeLog = await gotrueEntries(db, lookAlike.userId);
          await setRequest(child.id, daysAgo(31));
          const { error } = await rpc(service, child.id);
          if (error) throw new Error(`anonymize_account failed: ${error.message}`);
        }, 60_000);

        it("unlinks the child from the parent and leaves the parent's profile, account and log", async () => {
          expect(await profileOf(child.id)).toMatchObject({ parent_id: null, user_id: null });
          const { updated_at: _u, ...parentNow } = (await profileOf(parent.id)) ?? {};
          const { updated_at: _b, ...parentBefore } = (before.parent as Row) ?? {};
          expect(parentNow).toEqual(parentBefore);
          const { data } = await service.auth.admin.getUserById(parent.userId);
          expect(data.user?.email).toBe(parent.email);
          expect(await gotrueEntries(db, parent.userId)).toBe(before.parentLog);
        });

        it("keeps the parent's sign-in records, also those under the shared invite address", async () => {
          expect(await one('auth_events', n.parentEvent, 'user_email')).toEqual({
            user_email: parent.email,
          });
          expect(await one('auth_events', n.inviteToParent, 'user_email')).toEqual({
            user_email: parent.email,
          });
        });

        it("leaves the parent's own notification and anonymises the one about the child", async () => {
          expect(await one('in_app_notifications', n.parentOwn)).toEqual(before.parentOwn);
          expect(await one('in_app_notifications', n.parentAboutChild, 'title, body')).toEqual({
            title: '[uczeń] miała lekcję',
            body: 'Lekcja [uczeń]',
          });
        });

        it('leaves the sibling, and replaces only the payer in the purchase they paid for', async () => {
          expect(await profileOf(sibling.id)).toEqual(before.sibling);
          expect(await one('package_purchases', n.paidForSibling, 'description, payer_id')).toEqual(
            {
              description: `Pakiet Kuba${T} [uczeń], płaci [uczeń]`,
              payer_id: child.id,
            }
          );
        });

        it('leaves the notification and pending e-mail of a purchase the child only paid for', async () => {
          expect(await one('in_app_notifications', n.purchaseNotice)).toEqual(
            before.purchaseNotice
          );
          expect(await one('notification_queue', n.purchaseMail)).toEqual(before.purchaseMail);
          expect(before.purchaseMail).toMatchObject({ status: 'pending' });
        });

        it('leaves the account whose address contains the child’s', async () => {
          expect(await profileOf(lookAlike.id)).toEqual(before.lookAlike);
          expect(await gotrueEntries(db, lookAlike.userId)).toBe(before.lookAlikeLog);
          expect(before.lookAlikeLog).toBeGreaterThan(0);
          expect(await one('auth_events', n.lookAlikeEvent, 'user_email')).toEqual({
            user_email: lookAlike.email,
          });
        });
      });
    });

    describe('a deactivated shadow profile that is NOT anonymised', () => {
      const address = `anon-deact-${T}@${RLS_EMAIL_DOMAIN}`;
      let shadow = '';
      const hook = async () =>
        (
          await db.query<{ r: Row }>('select public.hook_before_user_created($1::jsonb) as r', [
            JSON.stringify({ user: { email: address } }),
          ])
        ).rows[0].r;
      const createAccount = async () => {
        const { data, error } = await service.auth.admin.createUser({
          email: address,
          password: RLS_TEST_PASSWORD,
          email_confirm: true,
          user_metadata: rlsUserMetadata(),
        });
        if (data.user) accounts.push(data.user.id);
        if (error || !data.user) throw new Error(`createUser(${address}): ${error?.message}`);
        return data.user.id;
      };

      beforeAll(async () => {
        shadow = await seedRow(service, 'profiles', {
          is_shadow: true,
          is_student: true,
          is_development: true,
          full_name: `Deact ${T}`,
          invite_email: address,
          is_active: false,
          deleted_at: new Date().toISOString(),
        });
        profiles.push(shadow);
      });

      // Documents a side effect of the deleted_at conditions: deactivation
      // closes the profile to sign-up, reactivation opens it again.
      it('cannot be claimed while deactivated, and can be after reactivation', async () => {
        expect(await hook()).toMatchObject({ error: { http_code: 403 } });
        const first = await createAccount(); // service role: no hook
        expect(await profileOf(shadow)).toMatchObject({ user_id: null, is_shadow: true });
        const { error: delErr } = await service.auth.admin.deleteUser(first);
        if (delErr) throw new Error(delErr.message);

        const { error } = await service
          .from('profiles')
          .update({ is_active: true, deleted_at: null })
          .eq('id', shadow);
        expect(error).toBeNull();
        expect(await hook()).toEqual({});
        const second = await createAccount();
        expect(await profileOf(shadow)).toMatchObject({ user_id: second, is_shadow: false });
      }, 60_000);
    });

    describe('edge cases: shadow profile, short name, substrings, metacharacters, Polish letters, common words', () => {
      const notesAfter = async (values: Row, notes: string) => {
        const id = await seedRow(service, 'profiles', {
          is_shadow: true,
          is_student: true,
          is_development: true,
          deletion_requested_at: daysAgo(31),
          ...values,
        });
        profiles.push(id);
        const lesson = await seedRow(service, 'lessons', {
          teacher_id: fx.teacherA.id,
          student_id: id,
          scheduled_at: daysAgo(35),
          notes,
        });
        const { data, error } = await rpc(service, id);
        expect(error).toBeNull();
        expect(data).toMatchObject({ status: 'anonymized', auth_user_deleted: false });
        expect(await profileOf(id)).toMatchObject({
          full_name: 'Usunięty użytkownik',
          user_id: null,
        });
        return (await one('lessons', lesson, 'notes'))?.notes;
      };

      it('anonymises a profile without an auth account and replaces only whole words', async () => {
        const notes = await notesAfter(
          { first_name: 'Al', last_name: 'Wąs.*(x)', full_name: 'Al Wąs.*(x)' },
          'Al Wąs.*(x) gra. Albert i Alicja, Wąsik, WĄS.*(X)! Wąs.*(x)y, KotWąs.*(x), Al.'
        );
        // 'Al' is under the 3-character threshold and stays; the rest is
        // literal (no regex), case-insensitive with Polish letters, whole word.
        expect(notes).toBe(
          '[uczeń] gra. Albert i Alicja, Wąsik, [uczeń]! Wąs.*(x)y, KotWąs.*(x), Al.'
        );
      });

      it('treats a Polish letter beside a name as part of the word, and replaces a name that is a common word', async () => {
        const notes = await notesAfter(
          { first_name: 'Maja', last_name: 'Kostka', full_name: 'Maja Kostka' },
          'Maja zgubiła kostkę, a kostka pękła. żMaja, Majaś, ŁKostka, Kostkaś, MAJA.'
        );
        // 'kostka' (a guitar pick) is replaced too: the function cannot tell
        // the meaning, and replacing too much is the safe side.
        expect(notes).toBe(
          '[uczeń] zgubiła kostkę, a [uczeń] pękła. żMaja, Majaś, ŁKostka, Kostkaś, [uczeń].'
        );
      });
    });
  }
);
