'use client';

import { useCallback, useState, useTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { inviteUser } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/button';
import { InviteTeacherCard } from './InviteTeacherButton.Card';

type Props = {
  /** Buttons that sit beside this one in the page header (e.g. "+ Nowy uczeń"). */
  actions?: ReactNode;
};

/**
 * Admin-only: invite a colleague as a teacher. Design v2 1b: the header button
 * opens a card with the form right under the header. This component renders
 * into the header's flex row, so the open card takes a full-width line of its own.
 * `inviteUser` already existed with no UI caller; this is that caller.
 */
export const InviteTeacherButton = ({ actions }: Props) => {
  const t = useTranslations('Users');
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSend = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        const result = await inviteUser(email.trim(), name.trim(), 'teacher');
        if (!result.success) return setError(t('inviteErrorDeactivated'));
        setSent(true);
        setIsOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('inviteTeacherErrorFallback'));
      }
    });
  }, [email, name, t]);

  const canSend = name.trim().length > 0 && email.includes('@') && !isPending;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {sent ? (
          <span
            role="status"
            data-testid="invite-teacher-sent"
            className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.12em] text-[var(--success)]"
          >
            {t('inviteTeacherSentLabel')}
          </span>
        ) : (
          !isOpen && (
            <Button
              type="button"
              variant="secondary"
              data-testid="invite-teacher-open"
              onClick={() => setIsOpen(true)}
            >
              {t('inviteTeacherOpenButton')}
            </Button>
          )
        )}
        {actions}
      </div>
      {isOpen && (
        <InviteTeacherCard
          name={name}
          email={email}
          error={error}
          isPending={isPending}
          canSend={canSend}
          onName={setName}
          onEmail={setEmail}
          onSend={handleSend}
          onCancel={() => setIsOpen(false)}
        />
      )}
    </>
  );
};
