import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { DeletionRequests } from '@/components/users/deletion-requests/DeletionRequests';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { DELETION_REQUESTS_PATH } from '@/lib/auth/account-deletion.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { readDeletionRequests } from '@/lib/services/account-deletion-requests';

export const metadata = { title: 'Deletion requests' };

/**
 * Account-deletion requests, admin only (OpenProject #1882). The check is
 * here and again in `readDeletionRequests` and the action; a teacher or a
 * student is sent to the dashboard, as on the other admin pages.
 */
export default async function DeletionRequestsPage() {
  const { user, isAdmin } = await getUserWithRolesSSR();
  if (!user) redirect(`/sign-in?redirect=${DELETION_REQUESTS_PATH}`);
  if (!isAdmin) redirect('/dashboard');

  const read = await readDeletionRequests();
  return (
    <div className={themeFontClass}>
      <DeletionRequests list={'list' in read ? read.list : null} />
    </div>
  );
}
