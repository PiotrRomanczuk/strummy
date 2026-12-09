import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InviteTeacherButton } from './InviteTeacherButton';

const NEW_STUDENT_LINK =
  'inline-flex h-10 items-center justify-center rounded-lg bg-[var(--ink)] px-4 text-sm font-medium whitespace-nowrap text-[var(--paper)] no-underline max-md:min-h-11';

type Props = { title: string; count: number; isAdmin: boolean };

/** Eyebrow, H1, visible count and the header actions ("Zaproś nauczyciela" for admin, "+ Nowy uczeń"). */
export const UsersListHeader = ({ title, count, isAdmin }: Props) => {
  const t = useTranslations('Users');
  const newStudent = (
    <Link href="/dashboard/users/new" className={NEW_STUDENT_LINK}>
      {t('listNewStudentButton')}
    </Link>
  );
  return (
    <div className="mb-[18px] flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('listEyebrow')}
        </div>
        <h1 className="mt-1 mb-1.5 font-[family-name:var(--serif)] text-[40px] font-normal tracking-[-0.02em] italic max-md:text-[30px]">
          {title}
        </h1>
        <div className="text-[13px] text-[var(--ink-3)]">{t('listCountShown', { count })}</div>
      </div>
      {isAdmin ? (
        <InviteTeacherButton actions={newStudent} />
      ) : (
        <div className="flex gap-2">{newStudent}</div>
      )}
    </div>
  );
};
