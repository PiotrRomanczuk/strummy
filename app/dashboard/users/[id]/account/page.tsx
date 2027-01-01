import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { themeFontClass } from '@/components/shared/fonts.constants';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AccountHeader, accountState, AuthAccount } from '@/components/users/auth-account';
import { getAuthAccount } from '@/lib/services/auth-account-queries';

type PageProps = { params: Promise<{ id: string }> };

const FRAME = `${themeFontClass} mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-7`;

/** Admin only: the sign-in account behind a profile, as the auth server returns it. */
export default async function UserAccountPage({ params }: PageProps) {
  const { id } = await params;
  const result = await getAuthAccount(id);
  if (result.status === 'signed-out') redirect(`/sign-in?redirect=/dashboard/users/${id}/account`);
  if (result.status === 'forbidden') redirect('/dashboard');
  if (result.status === 'not-found') notFound();

  const { profile } = result;
  if (result.status !== 'ok') {
    const t = await getTranslations('AuthAccount');
    const hasNoAccount = result.status === 'no-account';
    return (
      <div className={FRAME}>
        <AccountHeader profile={profile} state={hasNoAccount ? 'no-account' : undefined} />
        <Alert variant={hasNoAccount ? 'default' : 'destructive'}>
          <AlertDescription>
            {hasNoAccount
              ? t('noAccount', { email: profile.inviteEmail ?? profile.email ?? t('empty') })
              : t('unavailable')}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const now = new Date();
  const json = JSON.stringify(result.account, null, 2);
  return (
    <div className={FRAME}>
      <AccountHeader profile={profile} state={accountState(result.account, now)} json={json} />
      <AuthAccount account={result.account} profileId={profile.id} json={json} now={now} />
    </div>
  );
}
