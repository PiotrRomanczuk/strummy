import { getTranslations } from 'next-intl/server';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeadsRow } from './TeacherLeads.Row';
import { TEACHER_LEADS_TEMPLATE } from './teacher-leads.helpers';

const COLUMNS = [
  'date',
  'name',
  'email',
  'phone',
  'preferredTime',
  'language',
  'source',
  'status',
  'action',
] as const;

/** The leads of one page: column headers and a row per lead. */
export async function TeacherLeadsTable({ leads }: { leads: TeacherLeadListItem[] }) {
  const t = await getTranslations('TeacherLeads');
  const columns: DataListColumn[] = COLUMNS.map((column) => ({
    label: column === 'action' ? '' : t(`column.${column}`),
  }));

  return (
    <DataList columns={columns} template={TEACHER_LEADS_TEMPLATE} dense>
      {leads.map((lead) => (
        <TeacherLeadsRow key={lead.id} lead={lead} />
      ))}
    </DataList>
  );
}
