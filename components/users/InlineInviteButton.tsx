'use client';

import { useCallback, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { inviteShadowUser, sendUserInvite } from '@/app/dashboard/actions';

type Props = {
  userId: string;
  inviteEmail: string;
  /**
   * True when this profile was already invited but never signed in. Its address
   * already lives on the row, so re-running inviteShadowUser would wrongly write
   * invite_email onto a non-shadow profile -- dispatch straight to sendUserInvite.
   */
  isResend?: boolean;
  /** People list on a phone (design v2 1d): "Zaproś" / "Ponów" in sans instead of the mono "ZAPROŚ →". */
  isShortOnPhone?: boolean;
};

export const InlineInviteButton = ({
  userId,
  inviteEmail,
  isResend = false,
  isShortOnPhone = false,
}: Props) => {
  const t = useTranslations('Users');
  // 'password-link': the student opened an earlier invite but never set a
  // password, so they got a set-your-password link instead (sendUserInvite).
  const [sent, setSent] = useState<false | 'invite' | 'password-link'>(false);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const handleInvite = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        const result = isResend
          ? await sendUserInvite(userId)
          : await inviteShadowUser(userId, inviteEmail);
        if (result?.success === false) {
          setError(t('inviteAddressTaken'));
          return;
        }
        setSent(result?.delivery ?? 'invite');
      } catch {
        // Next strips the text of a thrown error in production: show our own.
        setError(t('inviteInlineErrorFallback'));
      }
    });
  }, [userId, inviteEmail, isResend, t]);

  if (sent) {
    return (
      <span
        role="status"
        className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.08em] text-[var(--success)]"
      >
        {sent === 'password-link' ? t('invitePasswordLinkSentLabel') : t('inviteInlineSentLabel')}
      </span>
    );
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleInvite}
        disabled={isPending}
        className={`inline-flex items-center border-0 bg-transparent p-0 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.08em] max-[860px]:min-h-11 ${
          isShortOnPhone
            ? 'max-[860px]:px-2 max-[860px]:font-[family-name:var(--sans)] max-[860px]:text-[13px] max-[860px]:font-semibold max-[860px]:normal-case max-[860px]:tracking-normal'
            : ''
        } ${isPending ? 'cursor-wait text-[var(--ink-4)]' : 'cursor-pointer text-[var(--gold-2)]'}`}
      >
        {isPending ? (
          t('sendingLabel')
        ) : isShortOnPhone ? (
          <>
            <span className="min-[861px]:hidden">
              {isResend ? t('inviteInlineResendShort') : t('inviteInlineShort')}
            </span>
            <span className="max-[860px]:hidden">
              {isResend ? t('inviteInlineResendButtonLabel') : t('inviteInlineButtonLabel')}
            </span>
          </>
        ) : isResend ? (
          t('inviteInlineResendButtonLabel')
        ) : (
          t('inviteInlineButtonLabel')
        )}
      </button>
      {error && (
        <span
          role="alert"
          className="font-[family-name:var(--mono)] text-[11px] text-[var(--danger)]"
        >
          {error}
        </span>
      )}
    </span>
  );
};
