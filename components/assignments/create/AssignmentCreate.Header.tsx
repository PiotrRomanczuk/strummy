'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

type Props = {
  mode: 'create' | 'edit';
  /** Where "back" and "Cancel" lead; edit returns to the assignment. */
  backHref: string;
  backLabel: string;
  /** Subtitle: the one-per-student note on create, "For: {student}" on edit. */
  subtitle: string;
  formId: string;
  isSaving: boolean;
};

/**
 * Design v2 header. Desktop: back link, title, subtitle and Cancel + submit on
 * the right. Phone: the submit sticks above the bottom navigation.
 */
export const AssignmentCreateHeader = ({
  mode,
  backHref,
  backLabel,
  subtitle,
  formId,
  isSaving,
}: Props) => {
  const t = useTranslations('Assignments');
  const submitLabel = isSaving
    ? t('createFormSavingButton')
    : mode === 'edit'
      ? t('createFormSaveChangesButton')
      : t('createFormSendButton');

  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground md:min-h-0"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          {backLabel}
        </Link>
        <h1 className="mt-1 font-serif text-[34px] leading-none font-normal tracking-[-0.02em] md:text-[40px]">
          {mode === 'edit' ? t('createFormTitleEditLead') : t('createFormTitleNewLead')}{' '}
          <em className="text-gold-ink italic">{t('createFormTitleNoun')}</em>.
        </h1>
        <p className="mt-2 max-w-[520px] text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <div className="flex gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-40 max-md:border-t max-md:border-border max-md:bg-background max-md:px-4 max-md:py-3">
        <Button asChild variant="ghost" className="max-md:hidden">
          <Link href={backHref}>{t('createFormCancelLink')}</Link>
        </Button>
        <Button
          type="submit"
          form={formId}
          loading={isSaving}
          data-testid="assignment-submit"
          className="max-md:h-12 max-md:flex-1"
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
};
