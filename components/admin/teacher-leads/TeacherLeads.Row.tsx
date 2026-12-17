import { getFormatter, getTranslations } from 'next-intl/server';

import {
  DataListActionCell,
  DataListCell,
  DataListRow,
  DataListTitle,
} from '@/components/shared/DataList';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeadsReplyButton } from './TeacherLeads.ReplyButton';
import { TEACHER_LEADS_TEMPLATE, isLeadHandled } from './teacher-leads.helpers';

const KNOWN_LOCALES = ['pl', 'en'];

const statusClass = (isHandled: boolean) =>
  `inline-flex rounded-full border px-2 py-0.5 text-[12px] ${
    isHandled
      ? 'border-[var(--rule)] text-[var(--ink-4)]'
      : 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]'
  }`;

/** One lead: date, name, address, language, source, status and the reply toggle. */
export async function TeacherLeadsRow({ lead }: { lead: TeacherLeadListItem }) {
  const [t, format] = await Promise.all([getTranslations('TeacherLeads'), getFormatter()]);
  const isHandled = isLeadHandled(lead.status);
  const language =
    lead.locale && KNOWN_LOCALES.includes(lead.locale) ? t(`locale.${lead.locale}`) : lead.locale;
  const email = (
    <a href={`mailto:${lead.email}`} className="underline-offset-4 hover:underline">
      {lead.email}
    </a>
  );
  const status = <span className={statusClass(isHandled)}>{t(`status.${lead.status}`)}</span>;

  return (
    <DataListRow
      template={TEACHER_LEADS_TEMPLATE}
      testId="teacher-lead-row"
      dense
      mobileSplit
      mobileTrail={status}
      mobileMeta={email}
    >
      <DataListCell mono>
        <time dateTime={lead.created_at}>
          {format.dateTime(new Date(lead.created_at), { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </DataListCell>
      <DataListTitle>{lead.full_name}</DataListTitle>
      <DataListCell>{email}</DataListCell>
      <DataListCell>{language ?? '—'}</DataListCell>
      <DataListCell>{lead.source ?? '—'}</DataListCell>
      <DataListCell>{status}</DataListCell>
      <DataListActionCell>
        <TeacherLeadsReplyButton leadId={lead.id} isHandled={isHandled} leadName={lead.full_name} />
      </DataListActionCell>
    </DataListRow>
  );
}
