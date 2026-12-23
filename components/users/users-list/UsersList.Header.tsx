import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';
import { DELETION_REQUESTS_PATH } from '@/lib/auth/account-deletion.constants';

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
  // Admin only: the account-deletion requests live under the people list (#1882).
  const adminActions = (
    <>
      <Button asChild variant="outline">
        <Link href={DELETION_REQUESTS_PATH}>{t('deletionRequestsLink')}</Link>
      </Button>
      {newStudent}
    </>
  );
  return (
    <div className="mb-4">
      <ListPageHeader
        eyebrow={t('listEyebrow')}
        title={title}
        subtitle={t('listCountShown', { count })}
        extraActions={isAdmin ? <InviteTeacherButton actions={adminActions} /> : newStudent}
        actionsClassName={isAdmin ? 'contents' : undefined}
      />
    </div>
  );
};
