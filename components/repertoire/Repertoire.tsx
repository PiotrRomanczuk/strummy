import { getTranslations } from 'next-intl/server';

import { DataList, type DataListColumn } from '@/components/shared/DataList';
import type { StudentRepertoireWithSong } from '@/types/StudentRepertoire';

import { RepertoireEmpty } from './Repertoire.Empty';
import { RepertoireFiltersBar } from './Repertoire.Filters';
import { RepertoireHeader } from './Repertoire.Header';
import { filterEntries, stageCounts, type RepertoireFilters } from './repertoire-filters.helpers';
import { RepertoireRow } from './RepertoireRow';

interface RepertoireProps {
  entries: StudentRepertoireWithSong[];
  /** True when the viewer owns this repertoire (student self-edit notes/difficulty). */
  canEdit: boolean;
  filters: RepertoireFilters;
  /** Set when the teacher turned the chord map on for this student. */
  chordMapHref?: string;
  /** The student asked for the chord map while it is off for them. */
  isChordMapOff?: boolean;
}

/** Title · Author · Stage · Last practised · notes toggle. */
const TEMPLATE = '1fr 190px 150px 140px 110px';

/**
 * Repertoire surface (design v2 1a/1b): a scannable table on the shared
 * DataList primitive. Notes and difficulty sit behind a per-row toggle, shown
 * only to the student who owns the repertoire.
 */
export async function Repertoire(props: RepertoireProps) {
  const { entries, canEdit, filters, chordMapHref, isChordMapOff } = props;
  const t = await getTranslations('Repertoire');
  const tSongs = await getTranslations('Songs');

  // Counts come from the unfiltered set (minus the search) so selecting a
  // stage does not zero out every other chip and strand the user.
  const counts = stageCounts(entries, filters.search);
  const visible = filterEntries(entries, filters);
  const isFiltered = Boolean(filters.search || filters.stage);
  const subtitle = isFiltered
    ? t('subtitleFiltered', { shown: visible.length, total: entries.length })
    : t('subtitle', { count: entries.length });

  const columns: DataListColumn[] = [
    { label: tSongs('colTitle') },
    { label: tSongs('colAuthor') },
    { label: t('colStage') },
    { label: t('colLastPracticed'), align: 'right' },
    { label: '' },
  ];

  return (
    <div className="ui-dash-page min-h-full bg-[var(--ivory)] text-[13px] leading-[1.4] text-[var(--ink)]">
      <RepertoireHeader
        title={t('pageTitle')}
        subtitle={subtitle}
        chordMapHref={chordMapHref}
        chordMapLabel={t('chordMapLink')}
      />

      {isChordMapOff && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-4 py-3 text-[var(--ink-2)]"
        >
          {t('chordMapOff')}
        </p>
      )}

      <RepertoireFiltersBar filters={filters} counts={counts} />

      <DataList
        columns={columns}
        template={TEMPLATE}
        empty={<RepertoireEmpty isFiltered={isFiltered} />}
      >
        {visible.map((entry) => (
          <RepertoireRow key={entry.id} entry={entry} canEdit={canEdit} template={TEMPLATE} />
        ))}
      </DataList>
    </div>
  );
}
