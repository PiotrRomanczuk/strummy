'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { StudentRepertoireRow } from '@/lib/services/student-detail-queries';
import { EditableRow, ReadOnlyRow } from './StudentDetail.Repertoire.Row';
import { TabCard, TabEmpty, TabLink } from './StudentDetail.Section';

type Props = {
  repertoire: StudentRepertoireRow[];
  studentId: string;
  /** True when the viewer is staff (admin/teacher); enables the stage select and the import link. */
  canEdit: boolean;
};

const COLLAPSED_COUNT = 12;

/** Repertoire tab, design v2 1c: first 12 songs, "show all (N)", stage select for staff. */
export const StudentDetailRepertoire = ({ repertoire, studentId, canEdit }: Props) => {
  const t = useTranslations('Songs');
  const tUsers = useTranslations('Users');
  const [isExpanded, setIsExpanded] = useState(false);

  const count = repertoire.length;
  const visible = isExpanded ? repertoire : repertoire.slice(0, COLLAPSED_COUNT);
  const hasMore = count > COLLAPSED_COUNT;
  const Row = canEdit ? EditableRow : ReadOnlyRow;
  const subtitle = [tUsers('detailRepertoireTitle'), count > 0 ? String(count) : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <TabCard title={tUsers('detailTabRepertoire')} subtitle={subtitle}>
      {count === 0 ? (
        <TabEmpty
          action={
            canEdit ? (
              <TabLink href={`/dashboard/users/${studentId}/import`}>
                {tUsers('detailRepertoireImportLink')}
              </TabLink>
            ) : null
          }
        >
          {t('noSongsAssigned')}
        </TabEmpty>
      ) : (
        <div>
          {visible.map((row) => (
            <Row key={row.songId} row={row} />
          ))}
          {hasMore && (
            <div className="px-4 py-3 text-center md:px-5">
              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="cursor-pointer border-0 bg-transparent p-0 text-[13px] font-medium text-[var(--gold-2)] hover:underline"
              >
                {isExpanded ? t('showFewer') : t('showAllSongs', { count })}
              </button>
            </div>
          )}
        </div>
      )}
    </TabCard>
  );
};
