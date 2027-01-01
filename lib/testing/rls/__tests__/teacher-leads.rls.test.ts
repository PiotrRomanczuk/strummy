/**
 * RLS-real coverage for `teacher_leads` (migrations
 * `20260826150000_teacher_leads.sql`,
 * `20261230120000_teacher_leads_preferred_time.sql` and
 * `supabase/migrations/20270101010010_teacher_leads_keep_details.sql`).
 *
 * This table is unusual in that its writers have no account: the public
 * interest form is filled in by teachers who are evaluating Strummy. The
 * write path is therefore a SECURITY DEFINER function and NOT a table grant,
 * so the properties worth pinning are:
 *   - anon may call `submit_teacher_lead`, and only that,
 *   - anon may not read the table, and neither may a signed-in non-admin —
 *     these rows are other people's contact details,
 *   - submitting twice from one address neither duplicates the lead nor changes
 *     what is on file: a repeat request only fills in blanks,
 *   - the hourly caps, per address and for the whole form, actually cap,
 *   - reopen rule: with `p_reopen` an existing lead goes back to `new`, takes
 *     the new preferred time (none clears it) and a new source if one is given
 *     (none keeps the old one); without it status, source and time stay.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 */

import { createClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  type SeededUser,
} from '../index';

describeIfRls('teacher_leads RLS — public interest form', () => {
  const service = createServiceClient();
  const runId = Math.random().toString(36).slice(2, 10);
  const leadEmail = `rls-lead-${runId}@example.com`;
  const capEmail = `rls-cap-${runId}@example.com`;
  const timeEmail = `rls-time-${runId}@example.com`;
  const longTimeEmail = `rls-long-time-${runId}@example.com`;
  const reopenEmail = `rls-reopen-${runId}@example.com`;
  const keepEmail = `rls-keep-${runId}@example.com`;
  const oldCallEmail = `rls-old-call-${runId}@example.com`;
  const bareEmail = `rls-bare-${runId}@example.com`;
  const formCapEmail = `rls-form-cap-${runId}@example.com`;
  const emails = [
    formCapEmail,
    bareEmail,
    leadEmail,
    capEmail,
    timeEmail,
    longTimeEmail,
    reopenEmail,
    keepEmail,
    oldCallEmail,
  ];

  let anon: ReturnType<typeof createClient>;
  let student: SeededUser;
  let teacher: SeededUser;
  let admin: SeededUser;

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    [student, teacher, admin] = await Promise.all([
      createSignedInRlsUser(service, 'student', `lead-${runId}`),
      createSignedInRlsUser(service, 'teacher', `lead-${runId}`),
      createSignedInRlsUser(service, 'admin', `lead-${runId}`),
    ]);
  }, 30_000);

  afterAll(async () => {
    await service.from('teacher_leads').delete().in('email', emails);
    await service.from('auth_rate_limits').delete().in('identifier', emails);
    for (const user of [student, teacher, admin]) {
      if (user?.userId) await service.auth.admin.deleteUser(user.userId);
    }
  });

  /** The lead the first test submitted, read past RLS. */
  const leadRow = async () => {
    const { data } = await service
      .from('teacher_leads')
      .select('id, status')
      .eq('email', leadEmail)
      .single();
    if (!data) throw new Error('seeded lead missing');
    return data as { id: string; status: string };
  };

  it('lets an anonymous visitor submit through the function', async () => {
    const { data, error } = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Anna Kowalska',
      p_email: leadEmail,
      p_teaching_context: 'private',
      p_student_count: '6-15',
      p_biggest_pain: 'Ginę w notatkach',
      p_wants_contact: true,
      p_source: 'facebook',
      p_locale: 'pl',
    });
    expect(error).toBeNull();
    expect(typeof data).toBe('string');
  });

  it('keeps the details on file when the same address submits again', async () => {
    const stored = async () => {
      const { data } = await service.from('teacher_leads').select('*').eq('email', leadEmail);
      expect(data).toHaveLength(1);
      return data?.[0];
    };
    // Every value differs from the stored one; phone is the only blank.
    const { error } = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Somebody Else',
      p_email: leadEmail.toUpperCase(),
      p_phone: '500 000 001',
      p_teaching_context: 'school',
      p_student_count: '1-5',
      p_biggest_pain: 'Inny powód',
      p_wants_contact: false,
      p_locale: 'en',
      p_reopen: true,
    });
    expect(error).toBeNull();
    const onFile = {
      full_name: 'Anna Kowalska',
      phone: '500 000 001',
      teaching_context: 'private',
      student_count: '6-15',
      biggest_pain: 'Ginę w notatkach',
      wants_contact: true,
      source: 'facebook',
      locale: 'pl',
    };
    expect(await stored()).toMatchObject(onFile);

    const again = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Somebody Else',
      p_email: leadEmail,
      p_phone: '500 000 002',
    });
    expect(again.error).toBeNull();
    expect(await stored()).toMatchObject(onFile);
  });

  it('rejects a malformed address', async () => {
    const { error } = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Broken',
      p_email: 'not-an-email',
    });
    expect(error).not.toBeNull();
  });

  it('caps repeated submissions from one address', async () => {
    for (let i = 0; i < 5; i++) {
      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Spam',
        p_email: capEmail,
      });
      expect(error).toBeNull();
    }
    const { error } = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Spam',
      p_email: capEmail,
    });
    expect(error?.message).toContain('too many submissions');
  });

  it('caps the form as a whole, whatever address is used', async () => {
    const identifier = `rls-form-cap-${runId}`;
    const filled = await service
      .from('auth_rate_limits')
      .insert(Array.from({ length: 50 }, () => ({ identifier, operation: 'submit_teacher_lead' })));
    const refused = await anon.rpc('submit_teacher_lead', {
      p_full_name: 'Spam',
      p_email: formCapEmail,
    });
    // First, so the form works again for everybody else on this database.
    const emptied = await service.from('auth_rate_limits').delete().eq('identifier', identifier);

    expect([filled.error, emptied.error]).toEqual([null, null]);
    expect(refused.error?.message).toContain('too many submissions');
    const { data } = await service.from('teacher_leads').select('id').eq('email', formCapEmail);
    expect(data).toEqual([]);
  });

  describe('preferred time and reopening', () => {
    type Triage = { status: string; source: string | null; preferred_time: string | null };

    /** What the admin sees on the leads list for this address. */
    const adminReads = async (email: string): Promise<Triage> => {
      const { data, error } = await admin.client
        .from('teacher_leads')
        .select('status, source, preferred_time')
        .eq('email', email)
        .single();
      expect(error).toBeNull();
      return data as unknown as Triage;
    };

    /** A lead filed from `source`, with a time on it, that the owner already answered. */
    const seedContactedLead = async (email: string, source: string) => {
      const filed = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: email,
        p_source: source,
        p_preferred_time: 'środa w południe',
      });
      expect(filed.error).toBeNull();
      const { error } = await admin.client
        .from('teacher_leads')
        .update({ status: 'contacted' })
        .eq('email', email);
      expect(error).toBeNull();
    };

    it('stores preferred_time', async () => {
      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: timeEmail,
        p_preferred_time: 'wtorek po 18',
      });
      expect(error).toBeNull();
      expect((await adminReads(timeEmail)).preferred_time).toBe('wtorek po 18');
    });

    it('trims preferred_time and caps it at 200 characters', async () => {
      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: longTimeEmail,
        p_preferred_time: `  ${'a'.repeat(250)}  `,
      });
      expect(error).toBeNull();
      expect((await adminReads(longTimeEmail)).preferred_time).toBe('a'.repeat(200));
    });

    it('a repeat request with p_reopen reopens the lead', async () => {
      await seedContactedLead(reopenEmail, 'onboarding');

      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: reopenEmail,
        p_source: 'telefon',
        p_preferred_time: 'sobota rano',
        p_reopen: true,
      });
      expect(error).toBeNull();
      expect(await adminReads(reopenEmail)).toEqual({
        status: 'new',
        source: 'telefon',
        preferred_time: 'sobota rano',
      });
    });

    it('a bare reopening request keeps the old source and clears the time', async () => {
      await seedContactedLead(bareEmail, 'onboarding');

      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: bareEmail,
        p_reopen: true,
      });
      expect(error).toBeNull();
      expect(await adminReads(bareEmail)).toEqual({
        status: 'new',
        source: 'onboarding',
        preferred_time: null,
      });
    });

    it('a repeat request without p_reopen keeps status, first source and time', async () => {
      await seedContactedLead(keepEmail, 'telefon');

      // Every value differs from the stored one, so an overwrite would show.
      const { error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: keepEmail,
        p_source: 'onboarding',
        p_preferred_time: 'piątek',
      });
      expect(error).toBeNull();
      expect(await adminReads(keepEmail)).toEqual({
        status: 'contacted',
        source: 'telefon',
        preferred_time: 'środa w południe',
      });
    });

    it('the old nine-argument call still works', async () => {
      const { data, error } = await anon.rpc('submit_teacher_lead', {
        p_full_name: 'Anna Kowalska',
        p_email: oldCallEmail,
        p_phone: null,
        p_teaching_context: null,
        p_student_count: null,
        p_biggest_pain: null,
        p_wants_contact: true,
        p_source: null,
        p_locale: 'pl',
      });
      expect(error).toBeNull();
      expect(typeof data).toBe('string');
    });
  });

  it('hides the table from anon and from a signed-in non-admin', async () => {
    const anonRead = await anon.from('teacher_leads').select('id');
    expect(anonRead.data ?? []).toHaveLength(0);

    const studentRead = await student.client.from('teacher_leads').select('id');
    expect(studentRead.data ?? []).toHaveLength(0);

    const teacherRead = await teacher.client.from('teacher_leads').select('id');
    expect(teacherRead.data ?? []).toHaveLength(0);
  });

  it('lets an admin read the leads and mark one replied (#1214)', async () => {
    const { id } = await leadRow();

    const read = await admin.client.from('teacher_leads').select('id').eq('id', id);
    expect(read.data).toHaveLength(1);

    const { data, error } = await admin.client
      .from('teacher_leads')
      .update({ status: 'contacted' })
      .eq('id', id)
      .select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect((await leadRow()).status).toBe('contacted');

    await admin.client.from('teacher_leads').update({ status: 'new' }).eq('id', id);
    expect((await leadRow()).status).toBe('new');
  });

  it('refuses a teacher or a student marking a lead replied', async () => {
    const { id } = await leadRow();
    for (const user of [teacher, student]) {
      const { data } = await user.client
        .from('teacher_leads')
        .update({ status: 'contacted' })
        .eq('id', id)
        .select('id');
      // RLS filters the row out of the UPDATE instead of raising.
      expect(data ?? []).toHaveLength(0);
    }
    expect((await leadRow()).status).toBe('new');
  });

  it('refuses a direct insert that bypasses the function', async () => {
    const { error } = await anon
      .from('teacher_leads')
      .insert({ full_name: 'Direct', email: `direct-${runId}@example.com` });
    expect(error).not.toBeNull();
  });
});
