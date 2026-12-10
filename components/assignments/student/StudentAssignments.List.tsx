import { getTranslations } from 'next-intl/server';

import { DataList } from '@/components/shared/DataList';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import type { AssignmentRow } from '@/lib/services/assignment-list-params';

import { STUDENT_TEMPLATE } from '../assignments-list.constants';
import { StudentAssignmentRow } from './StudentAssignments.Row';

/** Left rail of the student view (design v2 1b): title block + one DataList row per assignment. */
export const StudentAssignmentsList = async ({
  rows,
  selectedId,
}: {
  rows: AssignmentRow[];
  selectedId?: string;
}) => {
  const t = await getTranslations('Assignments');
  const active = rows.filter(
    (r) => r.effectiveStatus !== 'completed' && r.effectiveStatus !== 'cancelled'
  ).length;

  return (
    <aside className="flex w-full flex-col gap-4 p-4 md:w-96 md:shrink-0 md:p-0">
      <ListPageHeader
        eyebrow={t('listEyebrowStudent')}
        title={t('listPageTitle')}
        subtitle={t('studentActiveCount', { count: active })}
      />
      <DataList
        columns={[{ label: t('listColTitle') }, { label: t('listColStatus'), align: 'right' }]}
        template={STUDENT_TEMPLATE}
        empty={t('listEmptyStudent')}
      >
        {rows.map((r) => (
          <StudentAssignmentRow key={r.id} row={r} isOpen={r.id === selectedId} />
        ))}
      </DataList>
    </aside>
  );
};
