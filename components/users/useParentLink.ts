import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { inviteParent, resendParentInvite, unlinkParent } from '@/app/actions/parent-link';
import { useIsHydrated } from '@/hooks/useIsHydrated';

/** `field` says which input the message belongs under; without it, it is for the whole card. */
export type ParentLinkFeedback = {
  kind: 'ok' | 'error';
  text: string;
  field?: 'name' | 'email';
} | null;

/** Action errors a teacher can act on get their own sentence; the rest a generic one. */
const ERROR_KEYS: Record<string, string> = {
  'This email belongs to a student or a teacher': 'parentErrorTaken',
  "This is the student's own email": 'parentErrorOwnEmail',
  'Invalid name or email': 'parentErrorInvalid',
  'This account is deactivated. Activate it first.': 'inviteErrorDeactivated',
};

const EMAIL_FIELD_KEYS = ['parentErrorTaken', 'parentErrorOwnEmail', 'inviteErrorDeactivated'];

/** Invite, re-send and unlink for the student page's parent card. */
export function useParentLink(studentId: string) {
  const t = useTranslations('Users');
  const router = useRouter();
  const isHydrated = useIsHydrated();
  const [feedback, setFeedback] = useState<ParentLinkFeedback>(null);
  const [isPending, startTransition] = useTransition();

  /** The action does not say which of the two fields is wrong: a blank name is the name's. */
  const fieldFor = (key: string, fullName: string): 'name' | 'email' | undefined => {
    if (EMAIL_FIELD_KEYS.includes(key)) return 'email';
    if (key === 'parentErrorInvalid') return fullName.trim() ? 'email' : 'name';
    return undefined;
  };

  const run = (action: () => ReturnType<typeof inviteParent>, okText: string, fullName = '') => {
    setFeedback(null);
    startTransition(async () => {
      const result = await action();
      if ('error' in result) {
        const key = ERROR_KEYS[result.error] ?? 'parentErrorGeneric';
        setFeedback({ kind: 'error', text: t(key), field: fieldFor(key, fullName) });
        return;
      }
      setFeedback(
        result.inviteError
          ? { kind: 'error', text: t('parentInviteFailed', { reason: result.inviteError }) }
          : { kind: 'ok', text: okText }
      );
      router.refresh();
    });
  };

  // Uncontrolled inputs read on submit: a value typed before hydration survives it.
  const invite = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const fullName = String(fields.get('fullName') ?? '');
    const email = String(fields.get('email') ?? '');
    run(() => inviteParent({ studentId, fullName, email }), t('parentInvited'), fullName);
  };

  return {
    feedback,
    // A click before hydration would be lost silently; the buttons wait for React.
    isBusy: isPending || !isHydrated,
    invite,
    resend: () => run(() => resendParentInvite({ studentId }), t('parentInvited')),
    unlink: () => run(() => unlinkParent({ studentId }), t('parentUnlinked')),
  };
}
