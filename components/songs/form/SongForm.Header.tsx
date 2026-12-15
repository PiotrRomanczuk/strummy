'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  /** Title node: `<>Dodaj <em>utwór</em>.</>`. */
  title: ReactNode;
  backHref: string;
  /** `id` of the `<form>` the buttons submit. */
  formId: string;
  isPending: boolean;
  submitLabel: string;
  cancelHref: string;
  /** Only the create form has a draft; pass it to show "Zapisz szkic". */
  onDraft?: () => void;
  onSubmit?: () => void;
  className?: string;
};

/** Design v2 header of the song form: "← Utwory", the title, and Anuluj / Zapisz szkic / primary. */
export const SongFormHeader = ({
  title,
  backHref,
  formId,
  isPending,
  submitLabel,
  cancelHref,
  onDraft,
  onSubmit,
  className,
}: Props) => {
  const t = useTranslations('Songs');

  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
      <div>
        <Link href={backHref} className="text-sm text-gold-ink hover:underline">
          {t('formBackLink')}
        </Link>
        <h1 className="mt-1 font-serif text-[32px] leading-tight font-normal tracking-[-0.02em] [&_em]:text-gold-ink">
          {title}
        </h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost">
          <Link href={cancelHref}>{t('formCancelButton')}</Link>
        </Button>
        {onDraft && (
          <Button
            type="submit"
            form={formId}
            variant="secondary"
            disabled={isPending}
            onClick={onDraft}
          >
            {t('formSaveDraftButton')}
          </Button>
        )}
        <Button
          type="submit"
          form={formId}
          loading={isPending}
          onClick={onSubmit}
          data-testid="song-save"
        >
          {isPending ? t('formSavingButton') : submitLabel}
        </Button>
      </div>
    </div>
  );
};
