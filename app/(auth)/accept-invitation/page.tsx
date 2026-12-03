import { getTranslations } from 'next-intl/server';
import { createClient } from '@/lib/supabase/server';
import { AuthLayout, AuthHeader } from '@/components/auth';
import AcceptInvitationForm from '@/components/auth/AcceptInvitationForm';
import { AcceptInvitationSessionGate } from '@/components/auth/AcceptInvitationSessionGate';

export default async function AcceptInvitationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Invited users arrive via a GoTrue hash redirect with no cookie session, so
  // getUser() is null for them and the form handles the hash. A cookie session
  // means someone is already signed in on this device — possibly someone else
  // (the teacher's laptop). The invite tokens are in the fragment the server
  // never sees, so the gate decides client-side: offer "sign out and continue"
  // when the link carries an invite, otherwise go to the dashboard as before.
  const t = await getTranslations('Auth');
  return (
    <AuthLayout>
      <AuthHeader title={t('acceptTitle')} subtitle={t('acceptSubtitle')} />
      {user ? <AcceptInvitationSessionGate email={user.email ?? ''} /> : <AcceptInvitationForm />}
    </AuthLayout>
  );
}
