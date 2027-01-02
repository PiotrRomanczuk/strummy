'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { AssignmentCreateError } from './AssignmentCreate.Error';

type Props = { mode: 'create' | 'edit'; cancelHref: string; isSaving: boolean; error: string };

/**
 * The end of the form: send or save. On a phone it stays above
 * the bottom nav (4rem + safe area); the shadow fills the gap the lower nav leaves.
 */
export const AssignmentCreateBar = ({ mode, cancelHref, isSaving, error }: Props) => {
  const t = useTranslations('Assignments');
  const label = mode === 'edit' ? t('createFormSaveChangesButton') : t('createFormSendButton');

  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap gap-3 border-t border-border bg-[var(--ivory)] px-4 py-3 shadow-[0_1rem_0_var(--ivory)] md:static md:mx-0 md:px-0 md:pt-5 md:shadow-none">
      {/* Beside the button: the top of the form is off the screen by now. */}
      {error && <AssignmentCreateError message={error} />}
      <Button
        type="submit"
        size="lg"
        disabled={isSaving}
        data-testid="assignment-submit"
        className="max-md:w-full"
      >
        {isSaving ? t('createFormSavingButton') : label}
      </Button>
      <Button asChild variant="ghost" size="lg" className="max-md:hidden">
        <Link href={cancelHref}>{t('createFormCancelLink')}</Link>
      </Button>
    </div>
  );
};
