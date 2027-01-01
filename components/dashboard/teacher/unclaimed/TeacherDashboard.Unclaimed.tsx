import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import {
  DataList,
  DataListActionCell,
  DataListRow,
  DataListTitle,
} from '@/components/shared/DataList';
import { Button } from '@/components/ui/button';
import { InlineInviteButton } from '@/components/users/InlineInviteButton';

import { UNCLAIMED_ROWS_SHOWN, type UnclaimedRow } from './teacher-unclaimed.helpers';

/** Student and why they have no account yet, then the invitation. */
const TEMPLATE = 'minmax(0, 1fr) auto';

const StudentRow = async ({ row }: { row: UnclaimedRow }) => {
  const t = await getTranslations('TeacherHome');
  const name = row.name ?? row.inviteAddress ?? t('studentFallback');

  return (
    <DataListRow
      template={TEMPLATE}
      href={`/dashboard/users/${row.studentId}`}
      label={name}
      dense
      mobileSplit
      testId="unclaimed-row"
    >
      <DataListTitle>
        <span className="block truncate text-[13px] font-medium not-italic">{name}</span>
        <span className="block truncate text-[12px] not-italic text-[var(--ink-3)]">
          {t(`unclaimed.reason.${row.reason}`)}
        </span>
      </DataListTitle>
      {row.inviteAddress && (
        <DataListActionCell>
          <InlineInviteButton
            userId={row.studentId}
            inviteEmail={row.inviteAddress}
            isResend={row.isResend}
          />
        </DataListActionCell>
      )}
    </DataListRow>
  );
};

/**
 * "Haven't claimed their account yet": students who cannot sign in, so cannot
 * log practice. They get an invitation here instead of a "no practice" flag in
 * Needs attention (owner decision 2026-12-24). Hidden when there is nobody.
 */
export const UnclaimedStudentsCard = async ({ rows }: { rows: UnclaimedRow[] }) => {
  if (rows.length === 0) return null;
  const t = await getTranslations('TeacherHome');
  const hidden = rows.length - UNCLAIMED_ROWS_SHOWN;

  return (
    <section data-testid="unclaimed-students" aria-labelledby="unclaimed-students-title">
      <div className="rounded-t-[10px] border border-[var(--rule)] bg-[var(--card)] px-5 py-3">
        <h2 id="unclaimed-students-title" className="m-0 text-sm font-semibold text-[var(--ink)]">
          {t('unclaimed.title', { count: rows.length })}
        </h2>
        <p className="m-0 text-[12.5px] text-[var(--ink-3)]">{t('unclaimed.hint')}</p>
      </div>
      <DataList attached dense hideHeader template={TEMPLATE} columns={[]}>
        {rows.slice(0, UNCLAIMED_ROWS_SHOWN).map((row) => (
          <StudentRow key={row.studentId} row={row} />
        ))}
      </DataList>
      {hidden > 0 && (
        <Button asChild variant="link" size="sm" className="mt-1">
          <Link href="/dashboard/users" prefetch={false}>
            {t('unclaimed.more', { count: hidden })}
          </Link>
        </Button>
      )}
    </section>
  );
};
