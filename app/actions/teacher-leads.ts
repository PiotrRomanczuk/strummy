'use server';

import { headers } from 'next/headers';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import type { ActionResult } from '@/lib/api/action-result';
import transporter, { MAIL_FROM, MAIL_REPLY_TO, isSmtpConfigured } from '@/lib/email/smtp-client';
import { LOCALE_COOKIE, isAppLocale, resolveLocaleFromAcceptLanguage } from '@/i18n/locales';
import {
  TeacherLeadFormSchema,
  type TeacherLeadFormData,
  type TeacherLeadFormValues,
} from '@/schemas/TeacherLeadSchema';
import { generateTeacherLeadNotificationHtml } from '@/lib/email/templates/teacher-lead-notification';
import { cookies } from 'next/headers';

const log = createLogger('teacher-leads');

/** `error` of the refusal is an i18n key, not prose — the form renders it through next-intl. */
export type SubmitTeacherLeadResult = ActionResult<{ success: true }>;

/**
 * Public interest form. Callable with no session at all, and deliberately NOT
 * behind `guardTestAccountMutation`: a visitor signed into the demo studio is
 * exactly who this form is for, and the guard would silently reject them.
 *
 * All validation that matters is re-done inside `submit_teacher_lead()` — this
 * layer is for the error messages, not for the security boundary.
 */
export async function submitTeacherLead(
  formData: TeacherLeadFormData
): Promise<SubmitTeacherLeadResult> {
  const parsed = TeacherLeadFormSchema.safeParse(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'validation.generic' };
  }

  // Honeypot: report success so a bot has nothing to tune against, and write
  // nothing. A real submission can never populate this field.
  if (parsed.data.website) {
    log.info('honeypot submission dropped', { action: 'submit' });
    return { success: true };
  }

  const locale = await resolveLocale();
  // One value for the row and the mail. The database trims spaces only.
  const preferredTime = parsed.data.preferredTime?.trim() || null;
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('submit_teacher_lead', {
    p_full_name: parsed.data.fullName,
    p_email: parsed.data.email,
    p_phone: parsed.data.phone || null,
    p_teaching_context: parsed.data.teachingContext ?? null,
    p_student_count: parsed.data.studentCount ?? null,
    p_biggest_pain: parsed.data.biggestPain || null,
    p_wants_contact: parsed.data.wantsContact,
    p_source: parsed.data.source || null,
    p_locale: locale,
    p_preferred_time: preferredTime,
    // A request through the form is a fresh one: the lead comes back as new.
    p_reopen: true,
  });

  if (error) {
    // The function raises check_violation for both bad input and the hourly
    // cap; the cap is the only one a valid form can hit, so say so.
    const isRateLimited = error.message.includes('too many submissions');
    log.error('submit failed', undefined, { action: 'submit', code: error.code, isRateLimited });
    return { error: isRateLimited ? 'errors.rateLimited' : 'errors.generic' };
  }

  // Best-effort: a lead is already safely stored, so a dead SMTP relay must not
  // turn a successful submission into a visible failure.
  const leadId = String(data);
  void notifyOwner({ ...parsed.data, preferredTime }, leadId, locale).catch((notifyError) => {
    // A relay's message can quote the recipient, so only its codes are logged.
    const { code, responseCode } = (notifyError ?? {}) as MailFailure;
    log.error('owner notification failed', undefined, { leadId, code, responseCode });
  });

  return { success: true };
}

type MailFailure = { code?: string; responseCode?: number };

async function resolveLocale(): Promise<string> {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isAppLocale(cookieLocale)) return cookieLocale;
  return resolveLocaleFromAcceptLanguage((await headers()).get('accept-language'));
}

async function notifyOwner(
  lead: Omit<TeacherLeadFormValues, 'preferredTime'> & { preferredTime: string | null },
  leadId: string,
  locale: string
): Promise<void> {
  if (!isSmtpConfigured()) {
    log.warn('SMTP not configured, skipping owner notification', { leadId });
    return;
  }

  const subject = `Nowy nauczyciel zainteresowany Strummy: ${lead.fullName}`;

  await transporter.sendMail({
    from: MAIL_FROM,
    to: MAIL_REPLY_TO,
    replyTo: lead.email,
    subject,
    html: generateTeacherLeadNotificationHtml({
      fullName: lead.fullName,
      email: lead.email,
      phone: lead.phone || null,
      preferredTime: lead.preferredTime,
      teachingContext: lead.teachingContext ?? null,
      studentCount: lead.studentCount ?? null,
      biggestPain: lead.biggestPain || null,
      wantsContact: lead.wantsContact,
      source: lead.source || null,
      locale,
      leadId,
    }),
  });
}
