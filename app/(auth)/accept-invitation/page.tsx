import { createClient } from '@/lib/supabase/server';
import { isPasswordPending } from '@/lib/auth/password-pending';
import { AuthLayout } from '@/components/auth';
import AcceptInvitationForm from '@/components/auth/accept-invitation/AcceptInvitationForm';
import { AcceptInvitationSessionGate } from '@/components/auth/accept-invitation/AcceptInvitationSessionGate';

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
  // The exception is the invitee themselves, back before choosing a password
  // (#3732): the form sets it on this session (no hash → cookie session).
  const hasGate = user !== null && !isPasswordPending(user);
  return (
    <AuthLayout>
      {hasGate ? (
        <AcceptInvitationSessionGate email={user.email ?? ''} />
      ) : (
        <AcceptInvitationForm />
      )}
    </AuthLayout>
  );
}
