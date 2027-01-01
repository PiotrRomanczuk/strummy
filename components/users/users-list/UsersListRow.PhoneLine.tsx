import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { UserListRow } from '@/lib/services/users-list-queries';

import { LEVEL_KEYS, labelFor } from '../student-labels.helpers';
import { nextLessonShort, type AccountState } from './users-list.helpers';

const DOT: Record<Exclude<AccountState, 'active'>, string> = {
  invited: 'bg-[var(--gold)]',
  none: 'bg-[var(--ink-4)]',
  deactivated: 'bg-[var(--danger)]',
};

type Props = {
  row: UserListRow;
  state: AccountState;
  locale: string;
  /** Shown for an active person with no level and no lesson (admin: the roles). */
  fallback: string;
};

/**
 * Design v2 1d, the line under the name on a phone: an account that is not in
 * use yet says so with a dot; an active one shows level · next lesson.
 */
export const UsersListPhoneLine = ({ row, state, locale, fallback }: Props) => {
  const t = useTranslations('Users');
  if (state !== 'active') {
    return (
      <span className="flex min-w-0 items-center gap-1.5" data-phone-line={state}>
        <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', DOT[state])} />
        <span className="truncate">{t(`phoneLine.${state}`)}</span>
      </span>
    );
  }
  const parts = [
    row.skillLevel ? labelFor(LEVEL_KEYS, row.skillLevel, t) : null,
    row.nextLessonAt ? nextLessonShort(row.nextLessonAt, locale) : null,
  ].filter(Boolean);
  return (
    <span className="block truncate" data-phone-line="active">
      {parts.length > 0 ? parts.join(' · ') : fallback}
    </span>
  );
};
