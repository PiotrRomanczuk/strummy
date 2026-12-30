/**
 * `submitTeacherLead` against the real dev database: the action, the
 * `submit_teacher_lead` function and the table. Only SMTP is faked (and
 * `next/headers`, which jest.config.rls.ts maps for every suite).
 */
import transporter from '@/lib/email/smtp-client';
import { actAsAnonymous, createServiceClient, describeIfRls } from '@/lib/testing/rls';

import { submitTeacherLead } from './teacher-leads';

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { sendMail: jest.fn() },
  MAIL_FROM: 'from@example.com',
  MAIL_REPLY_TO: 'owner@example.com',
  isSmtpConfigured: () => true,
}));

const sendMail = transporter.sendMail as jest.Mock;

describeIfRls('submitTeacherLead — action against the dev database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}`;
  const email = (label: string) => `action-${label}-${token}@example.com`;
  const emails = ['ok', 'honeypot', 'invalid', 'cap', 'smtp', 'time', 'blank', 'again', 'trim'].map(
    email
  );

  const rowsFor = async (address: string) => {
    const { data, error } = await service.from('teacher_leads').select('*').eq('email', address);
    if (error) throw new Error(error.message);
    return data ?? [];
  };

  beforeEach(() => {
    actAsAnonymous();
    sendMail.mockResolvedValue({});
  });

  afterAll(async () => {
    const leads = await service.from('teacher_leads').delete().in('email', emails);
    const limits = await service.from('auth_rate_limits').delete().in('identifier', emails);
    const failed = leads.error ?? limits.error;
    if (failed) throw new Error(`cleanup failed: ${failed.message}`);
  });

  it('stores the lead of an anonymous visitor and notifies the owner', async () => {
    const result = await submitTeacherLead({
      fullName: 'Anna Testowa',
      email: email('ok'),
      wantsContact: true,
      source: 'facebook',
    });

    expect(result).toEqual({ success: true });
    const [row] = await rowsFor(email('ok'));
    expect(row).toMatchObject({ full_name: 'Anna Testowa', source: 'facebook' });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ replyTo: email('ok') }));
  });

  it('stores the preferred time and puts it in the mail to the owner', async () => {
    const result = await submitTeacherLead({
      fullName: 'Anna Testowa',
      email: email('time'),
      preferredTime: 'wtorek po 18',
    });

    expect(result).toEqual({ success: true });
    const [row] = await rowsFor(email('time'));
    expect(row).toMatchObject({ preferred_time: 'wtorek po 18' });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Nowy nauczyciel zainteresowany Strummy: Anna Testowa',
        replyTo: email('time'),
        html: expect.stringContaining('wtorek po 18'),
      })
    );
  });

  it('treats a time of only spaces as none, in the row and in the mail', async () => {
    sendMail.mockClear();

    await submitTeacherLead({
      fullName: 'Iga Testowa',
      email: email('blank'),
      preferredTime: '   ',
    });

    const [row] = await rowsFor(email('blank'));
    expect(row).toMatchObject({ preferred_time: null });
    expect(sendMail.mock.calls[0][0].html).not.toContain('Kiedy pasuje');
  });

  // The database trims spaces only; the action has to drop tabs and line breaks too.
  it('stores the same trimmed time as the mail shows', async () => {
    await submitTeacherLead({
      fullName: 'Ula Testowa',
      email: email('trim'),
      preferredTime: '\n\t wtorek po 18 \t\n',
    });

    const [row] = await rowsFor(email('trim'));
    expect(row).toMatchObject({ preferred_time: 'wtorek po 18' });
  });

  it('reopens an answered lead on a new request and takes its source', async () => {
    const lead = { fullName: 'Ewa Testowa', email: email('again') };
    await submitTeacherLead({ ...lead, source: 'facebook' });
    const answered = await service
      .from('teacher_leads')
      .update({ status: 'contacted' })
      .eq('email', lead.email);
    expect(answered.error).toBeNull();

    const result = await submitTeacherLead({ ...lead, source: 'telefon' });

    expect(result).toEqual({ success: true });
    const rows = await rowsFor(lead.email);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'new', source: 'telefon' });
  });

  it('returns the validation key as the error and writes nothing', async () => {
    const result = await submitTeacherLead({ fullName: 'A', email: email('invalid') });

    expect(result).toEqual({ error: 'validation.nameRequired' });
    expect(await rowsFor(email('invalid'))).toHaveLength(0);
  });

  it('writes and sends nothing when the hidden field is filled', async () => {
    const result = await submitTeacherLead({
      fullName: 'Bot Testowy',
      email: email('honeypot'),
      website: 'http://spam.example',
    });

    expect(result).toEqual({ success: true });
    expect(await rowsFor(email('honeypot'))).toHaveLength(0);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('reports the hourly cap with its own key', async () => {
    const lead = { fullName: 'Spam Testowy', email: email('cap') };
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(await submitTeacherLead(lead)).toEqual({ success: true });
    }

    expect(await submitTeacherLead(lead)).toEqual({ error: 'errors.rateLimited' });
  });

  it('keeps the success when the owner notification fails', async () => {
    sendMail.mockRejectedValue(
      Object.assign(new Error(`rejected <${email('smtp')}>`), { responseCode: 550 })
    );
    const written: string[] = [];
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      written.push(String(chunk));
      return true;
    });

    const result = await submitTeacherLead({ fullName: 'Ola Testowa', email: email('smtp') });

    expect(result).toEqual({ success: true });
    expect(await rowsFor(email('smtp'))).toHaveLength(1);
    await new Promise((resolve) => setImmediate(resolve));
    stdout.mockRestore();
    expect(written.join('')).toContain('owner notification failed');
    expect(written.join('')).not.toContain(email('smtp'));
  });
});
