'use client';

import type { FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { StudentParent } from '@/lib/services/student-parent-queries';

import type { ParentLinkFeedback } from '../../useParentLink';

type Props = {
  id: string;
  parent: StudentParent;
  isBusy: boolean;
  feedback: ParentLinkFeedback;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

const FieldError = ({ id, text }: { id: string; text: string }) => (
  <p id={id} role="alert" className="text-[13px] text-[var(--danger)]">
    {text}
  </p>
);

/** Invite form of the parent row: both fields prefilled from the intake form, errors under the field. */
export const ParentInviteForm = ({ id, parent, isBusy, feedback, onSubmit }: Props) => {
  const t = useTranslations('Users');
  const error = feedback?.kind === 'error' ? feedback : null;
  const nameError = error?.field === 'name' ? error.text : null;
  const emailError = error?.field === 'email' ? error.text : null;

  return (
    <form
      id={id}
      onSubmit={onSubmit}
      className="flex flex-col gap-3 border-t border-[var(--rule-2)] px-[18px] py-3.5"
    >
      <p className="text-[13px] text-[var(--ink-3)]">{t('parentHint')}</p>
      <div className="grid gap-1.5">
        <Label htmlFor="parent-name">{t('parentNameLabel')}</Label>
        <Input
          id="parent-name"
          name="fullName"
          defaultValue={parent.suggestedName ?? ''}
          maxLength={120}
          required
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? 'parent-name-error' : undefined}
        />
        {nameError && <FieldError id="parent-name-error" text={nameError} />}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="parent-email">{t('parentEmailLabel')}</Label>
        <Input
          id="parent-email"
          name="email"
          type="email"
          defaultValue={parent.suggestedEmail ?? ''}
          maxLength={254}
          required
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? 'parent-email-error' : undefined}
        />
        {emailError && <FieldError id="parent-email-error" text={emailError} />}
      </div>
      <Button type="submit" size="sm" disabled={isBusy} className="self-start">
        {t('parentInvite')}
      </Button>
    </form>
  );
};
