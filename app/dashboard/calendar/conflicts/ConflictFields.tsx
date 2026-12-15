import { useTranslations } from 'next-intl';

import { formatConflictDate } from './conflict-format.helpers';
import type { Conflict } from './ConflictCard';
import { DiffRow } from './DiffRow';

/** Header and the title / date / notes rows of one conflict (Strummy vs Google). */
export function ConflictFields({ conflict }: { conflict: Conflict }) {
  const t = useTranslations('Calendar');
  const local = conflict.lesson;
  const remote = conflict.conflict_data;
  const columns = { local: t('conflictColStrummy'), remote: t('conflictColGoogle') };
  const row = (label: string, a?: string | null, b?: string | null) => (
    <DiffRow
      label={label}
      local={a}
      remote={b}
      emptyLabel={t('conflictEmptyValue')}
      columns={columns}
    />
  );
  return (
    <>
      <div className="hidden grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)] border-t border-[var(--rule-2)] font-[family-name:var(--mono)] text-[10px] uppercase tracking-[.12em] text-[var(--ink-4)] md:grid">
        <div className="px-3 py-2">{t('fieldColumn')}</div>
        <div className="px-3 py-2">{columns.local}</div>
        <div className="px-3 py-2">{columns.remote}</div>
      </div>
      {row(t('fieldTitle'), local?.title, remote.remote_title)}
      {row(
        t('fieldDateTime'),
        formatConflictDate(local?.scheduled_at),
        formatConflictDate(remote.remote_scheduled_at)
      )}
      {row(t('fieldNotes'), local?.notes, remote.remote_notes)}
    </>
  );
}
