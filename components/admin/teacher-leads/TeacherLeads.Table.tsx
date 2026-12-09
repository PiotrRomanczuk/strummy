import { getTranslations } from 'next-intl/server';

import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeadsRow } from './TeacherLeads.Row';

const COLUMNS = ['date', 'name', 'email', 'language', 'source', 'status'] as const;

/** The leads of one page: column headers and a row per lead. */
export async function TeacherLeadsTable({ leads }: { leads: TeacherLeadListItem[] }) {
  const t = await getTranslations('TeacherLeads');

  return (
    <div className="overflow-x-auto rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
      <Table>
        <TableHeader>
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead
                key={column}
                className="font-mono text-[10px] uppercase tracking-[.14em] text-[var(--ink-4)]"
              >
                {t(`column.${column}`)}
              </TableHead>
            ))}
            <TableHead>
              <span className="sr-only">{t('column.action')}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TeacherLeadsRow key={lead.id} lead={lead} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
