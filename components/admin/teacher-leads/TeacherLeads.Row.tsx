import { getTranslations } from 'next-intl/server';

import { DataListActionCell, DataListCell, DataListRow } from '@/components/shared/DataList';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeadsContactCell, TeacherLeadsMobileContact } from './TeacherLeads.Contact';
import { TeacherLeadsIdentity } from './TeacherLeads.Identity';
import { TeacherLeadsReplyButton } from './TeacherLeads.ReplyButton';
import { TEACHER_LEADS_TEMPLATE, isLeadHandled } from './teacher-leads.helpers';

const statusClass = (isHandled: boolean) =>
  `inline-flex rounded-full border px-2 py-0.5 text-[12px] ${
    isHandled
      ? 'border-[var(--rule)] text-[var(--ink-4)]'
      : 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]'
  }`;

/** One lead: who and when, contact details, preferred time, status with the reply toggle. */
export async function TeacherLeadsRow({ lead }: { lead: TeacherLeadListItem }) {
  const t = await getTranslations('TeacherLeads');
  const isHandled = isLeadHandled(lead.status);
  const status = <span className={statusClass(isHandled)}>{t(`status.${lead.status}`)}</span>;

  return (
    <DataListRow
      template={TEACHER_LEADS_TEMPLATE}
      testId="teacher-lead-row"
      dense
      mobileSplit
      mobileTrail={status}
      mobileMeta={<TeacherLeadsMobileContact lead={lead} timeLabel={t('column.preferredTime')} />}
    >
      <TeacherLeadsIdentity lead={lead} />
      <DataListCell>
        <TeacherLeadsContactCell lead={lead} />
      </DataListCell>
      <DataListCell>
        <span className="block break-words whitespace-normal">{lead.preferred_time || '—'}</span>
      </DataListCell>
      <DataListActionCell>
        <div className="flex flex-col items-end gap-1.5">
          <span className="ui-datalist-desktop">{status}</span>
          <TeacherLeadsReplyButton
            leadId={lead.id}
            isHandled={isHandled}
            leadName={lead.full_name}
          />
        </div>
      </DataListActionCell>
    </DataListRow>
  );
}
