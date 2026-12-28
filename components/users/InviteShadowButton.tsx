'use client';

import { useCallback, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { inviteShadowUser } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Props = {
  userId: string;
  defaultEmail: string | null;
};

export const InviteShadowButton = ({ userId, defaultEmail }: Props) => {
  const t = useTranslations('Users');
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSend = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        const result = await inviteShadowUser(userId, email);
        if (result?.success === false) {
          setError(t('inviteAddressTaken'));
          return;
        }
        setSent(true);
        setIsOpen(false);
      } catch {
        // Next strips the text of a thrown error in production: show our own.
        setError(t('inviteShadowErrorFallback'));
      }
    });
  }, [userId, email, t]);

  if (sent) {
    return (
      <span
        data-testid="invite-shadow-sent"
        role="status"
        className="inline-flex h-10 items-center px-2 text-sm font-semibold text-[var(--success)]"
      >
        {t('inviteShadowSentLabel')}
      </span>
    );
  }

  if (!isOpen) {
    return (
      <Button type="button" data-testid="invite-shadow-open" onClick={() => setIsOpen(true)}>
        {t('inviteShadowOpenButton')}
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Input
          type="email"
          data-testid="invite-shadow-email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('inviteShadowEmailPlaceholder')}
          aria-label={t('inviteShadowEmailPlaceholder')}
          className="w-56"
        />
        <Button
          type="button"
          data-testid="invite-shadow-send"
          onClick={handleSend}
          loading={isPending}
        >
          {isPending ? t('sendingLabel') : t('inviteShadowSendButton')}
        </Button>
      </div>
      {error && (
        <p data-testid="invite-shadow-error" role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
};
