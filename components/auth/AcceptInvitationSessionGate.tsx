'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { createClient } from '@/lib/supabase/client';
import AcceptInvitationForm from '@/components/auth/AcceptInvitationForm';
import { ACCENT, EYEBROW, TITLE } from '@/components/auth/AcceptInvitationForm.States';

/** GoTrue types that land here carrying a session for the INVITED account. */
const INVITE_HASH_TYPES = ['invite', 'recovery'];

const hasInviteTokens = (hash: string): boolean => {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const type = params.get('type');
  return Boolean(params.get('access_token') && type && INVITE_HASH_TYPES.includes(type));
};

type Phase = 'conflict' | 'signingOut' | 'accept';

// The fragment is client-only: null on the server render, read once on the
// client — hydration-safe without setting state from an effect.
const noSubscribe = () => () => {};
const readHash = () => window.location.hash;
const serverHash = () => null;

const SignedInCard = ({ email }: { email: string }) => {
  const t = useTranslations('Auth');
  return (
    <div className="mb-1.5 flex items-center gap-3 rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-3">
      <div className="grid h-[34px] w-[34px] flex-none place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-mono text-xs font-medium uppercase text-[var(--gold-2)]">
        {email.slice(0, 2)}
      </div>
      <div className="min-w-0 text-[13.5px] font-medium break-words">
        {t('acceptSignedInAs', { email })}
      </div>
    </div>
  );
};

/**
 * Someone is already signed in on this device (typically the teacher's laptop
 * during a lesson) and an invite link is opened. The page used to redirect
 * them to their own dashboard and the invite silently vanished. The tokens
 * live in the URL fragment, which the server never sees — so the decision is
 * made here: a link carrying invite tokens asks to sign the current account
 * out (this device only) and then hands the untouched hash to the form;
 * anything else goes to the dashboard as before.
 */
export const AcceptInvitationSessionGate = ({ email }: { email: string }) => {
  const t = useTranslations('Auth');
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('conflict');
  const hash = useSyncExternalStore(noSubscribe, readHash, serverHash);
  const isInviteLink = hash !== null && hasInviteTokens(hash);

  useEffect(() => {
    if (hash !== null && !isInviteLink) router.replace('/dashboard');
  }, [hash, isInviteLink, router]);

  const signOutAndContinue = async () => {
    setPhase('signingOut');
    // `local`: end only this browser's session, not the teacher's other devices.
    await createClient()
      .auth.signOut({ scope: 'local' })
      .catch(() => undefined);
    setPhase('accept');
  };

  if (phase === 'accept') return <AcceptInvitationForm />;
  if (!isInviteLink) return null;

  return (
    <div data-testid="accept-invite-session-conflict">
      <div className={EYEBROW}>{t('acceptGateEyebrow')}</div>
      <h1 className={TITLE}>
        {t.rich('acceptGateTitle', { em: (c) => <em className={ACCENT}>{c}</em> })}
      </h1>
      <SignedInCard email={email} />
      <p className="mb-0 mt-3 text-sm leading-[1.55] text-[var(--ink-3)]">
        {t('acceptSignedInBody')}
      </p>
      <div className="mt-5 grid gap-2">
        <button
          type="button"
          onClick={signOutAndContinue}
          disabled={phase === 'signingOut'}
          className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[var(--ink)] px-4 text-[14.5px] font-medium text-[var(--paper)] disabled:bg-[var(--ink-4)]"
        >
          {phase === 'signingOut' ? t('acceptSigningOut') : t('acceptSignOutContinue')}
        </button>
        <button
          type="button"
          onClick={() => router.replace('/dashboard')}
          className="flex min-h-[46px] w-full items-center justify-center rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 text-[13.5px] font-medium text-[var(--ink-2)] hover:bg-[var(--paper)]"
        >
          {t('acceptKeepSession')}
        </button>
      </div>
    </div>
  );
};
