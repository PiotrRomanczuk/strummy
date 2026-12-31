'use client';

import { useCallback, useState, useTransition, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { inviteUser } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/button';
import { InviteTeacherCard } from './InviteTeacherButton.Card';

type Outcome = Awaited<ReturnType<typeof inviteUser>>;

const ERROR_TEXT = {
  accountDeactivated: 'inviteErrorDeactivated',
  mailNotSent: 'inviteTeacherErrorFallback',
  roleSavedMailNotSent: 'inviteTeacherErrorMailOnly',
  roleNotSaved: 'inviteTeacherErrorRole',
} as const satisfies Record<Extract<Outcome, { success: false }>['error'], string>;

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
  const [done, setDone] = useState<'mailed' | 'roleOnly' | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSend = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        const result = await inviteUser(email.trim(), name.trim(), 'teacher');
        if (!result.success) return setError(t(ERROR_TEXT[result.error]));
        setDone(result.isMailSent ? 'mailed' : 'roleOnly');
        setIsOpen(false);
      } catch {
        // Next strips the text of a thrown error in production: show our own.
        setError(t('inviteTeacherErrorFallback'));
      }
    });
  }, [email, name, t]);

  const openEmpty = () => {
    setName('');
    setEmail('');
    setError('');
    setDone(null);
    setIsOpen(true);
  };

  const canSend = name.trim().length > 0 && email.includes('@') && !isPending;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {done && (
          <span
            role="status"
            data-testid="invite-teacher-sent"
            className="max-w-[300px] text-[13px] text-[var(--success)]"
          >
            {t(done === 'mailed' ? 'inviteTeacherSentLabel' : 'inviteTeacherRoleOnlyLabel')}
          </span>
        )}
        {!isOpen && (
          <Button
            type="button"
            variant="secondary"
            data-testid="invite-teacher-open"
            onClick={openEmpty}
          >
            {t('inviteTeacherOpenButton')}
          </Button>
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
