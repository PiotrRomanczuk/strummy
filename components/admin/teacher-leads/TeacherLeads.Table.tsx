import { getTranslations } from 'next-intl/server';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeadsRow } from './TeacherLeads.Row';
import { TEACHER_LEADS_TEMPLATE } from './teacher-leads.helpers';

/** The leads of one page: column headers and a row per lead. */
export async function TeacherLeadsTable({ leads }: { leads: TeacherLeadListItem[] }) {
  const t = await getTranslations('TeacherLeads');
  // Each column stacks related fields, so the grid fits from 861 px up.
  const columns: DataListColumn[] = [
    { label: t('column.name') },
    { label: `${t('column.email')} · ${t('column.phone')}` },
    { label: t('column.preferredTime') },
    { label: t('column.status'), align: 'right' },
  ];

  return (
    <DataList columns={columns} template={TEACHER_LEADS_TEMPLATE} dense>
      {leads.map((lead) => (
        <TeacherLeadsRow key={lead.id} lead={lead} />
      ))}
    </DataList>
  );
}
