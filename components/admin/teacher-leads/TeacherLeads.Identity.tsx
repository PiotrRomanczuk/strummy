import { getFormatter, getTranslations } from 'next-intl/server';

import { DataListTitle } from '@/components/shared/DataList';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

const KNOWN_LOCALES = ['pl', 'en'];

/** Name, with the date, language and source under it on the desktop grid. */
export async function TeacherLeadsIdentity({ lead }: { lead: TeacherLeadListItem }) {
  const [t, format] = await Promise.all([getTranslations('TeacherLeads'), getFormatter()]);
  const language =
    lead.locale && KNOWN_LOCALES.includes(lead.locale) ? t(`locale.${lead.locale}`) : lead.locale;

  return (
    <div className="min-w-0">
      <DataListTitle isWrapped>{lead.full_name}</DataListTitle>
      <span className="ui-datalist-desktop block font-[family-name:var(--mono)] text-[12px] text-[var(--ink-3)]">
        <time dateTime={lead.created_at}>
          {format.dateTime(new Date(lead.created_at), { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </span>
      <span className="ui-datalist-desktop block break-words text-[12px] text-[var(--ink-3)]">
        <span>{language ?? '—'}</span> · <span>{lead.source ?? '—'}</span>
      </span>
    </div>
  );
}
