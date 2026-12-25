import { getTranslations } from 'next-intl/server';

import { DataList } from '@/components/shared/DataList';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { ListPagination } from '@/components/shared/ListPagination';
import {
  ASSIGNMENTS_PAGE_SIZE,
  type AssignmentListCounts,
  type AssignmentRow,
} from '@/lib/services/assignment-list-params';

import { studentHomeworkHref } from '../assignment-href.helpers';
import { STUDENT_TEMPLATE } from '../assignments-list.constants';
import { StudentAssignmentRow } from './StudentAssignments.Row';

type Props = {
  rows: AssignmentRow[];
  /** Counts over every page, not only the rows shown. */
  counts: AssignmentListCounts;
  selectedId?: string;
  page: number;
  total: number;
  totalPages: number;
};

/** Left rail of the student view (design v2 1b): title block, one DataList row per assignment, pager. */
export const StudentAssignmentsList = async ({
  rows,
  counts,
  selectedId,
  page,
  total,
  totalPages,
}: Props) => {
  const t = await getTranslations('Assignments');
  const active = counts.not_started + counts.in_progress + counts.overdue;
  const from = (page - 1) * ASSIGNMENTS_PAGE_SIZE + 1;
  const to = Math.min(page * ASSIGNMENTS_PAGE_SIZE, total);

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
          <StudentAssignmentRow key={r.id} row={r} isOpen={r.id === selectedId} page={page} />
        ))}
      </DataList>
      <ListPagination
        page={page}
        totalPages={totalPages}
        hrefForPage={(next) => studentHomeworkHref({ page: next })}
        labels={{
          prev: t('pagerPrev'),
          next: t('pagerNext'),
          status: t('pagerStatus', { from, to, total }),
        }}
      />
    </aside>
  );
};
