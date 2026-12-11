import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';

import { InviteTeacherButton } from '../InviteTeacherButton';

type Props = { title: string; count: number; isAdmin: boolean };

/** Shared list header with the people-list actions ("Zaproś nauczyciela" for admin, "+ Nowy uczeń"). */
export const UsersListHeader = ({ title, count, isAdmin }: Props) => {
  const t = useTranslations('Users');
  const newStudent = (
    <Button asChild>
      <Link href="/dashboard/users/new">{t('listNewStudentButton')}</Link>
    </Button>
  );
  return (
    <div className="mb-4">
      <ListPageHeader
        eyebrow={t('listEyebrow')}
        title={title}
        subtitle={t('listCountShown', { count })}
        extraActions={isAdmin ? <InviteTeacherButton actions={newStudent} /> : newStudent}
        actionsClassName={isAdmin ? 'contents' : undefined}
      />
    </div>
  );
};
