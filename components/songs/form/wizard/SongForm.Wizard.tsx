'use client';

import type { MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { SONG_FORM_SECTIONS } from '../song-form-sections.helpers';
import { WIZARD_STEPS } from './song-wizard.helpers';

type HeaderProps = {
  step: number;
  onStep: (step: number) => void;
  formId: string;
  isPending: boolean;
  /** Edit has no draft: the "Szkic" button is hidden and the label says "Edycja utworu". */
  isEdit?: boolean;
  cancelHref: string;
  onDraft?: (event: MouseEvent) => void;
};

/**
 * Design v2 phone header (2b): "Anuluj | Nowy utwór | Szkic", "Krok N z 4" with the
 * step name and a four-segment stepper. Phones only; desktop has its own header.
 */
export const SongWizardHeader = ({
  step,
  onStep,
  formId,
  isPending,
  isEdit = false,
  cancelHref,
  onDraft,
}: HeaderProps) => {
  const t = useTranslations('Songs');
  return (
    <div className="-mx-5 mb-5 border-b border-border bg-card px-5 pt-1.5 pb-4 md:hidden">
      <div className="mb-3 flex items-center justify-between">
        <Link
          href={cancelHref}
          className="inline-flex min-h-11 basis-1/3 items-center font-serif text-sm text-muted-foreground"
        >
          {t('formCancelButton')}
        </Link>
        <span className="basis-1/3 text-center font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
          {isEdit ? t('wizardEditSong') : t('wizardNewSong')}
        </span>
        {!onDraft ? (
          <span className="basis-1/3" aria-hidden="true" />
        ) : (
          <Button
            type="submit"
            variant="link"
            form={formId}
            disabled={isPending}
            onClick={onDraft}
            className="min-h-11 basis-1/3 justify-end px-0"
          >
            {t('wizardDraft')}
          </Button>
        )}
      </div>
      <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
        {t('wizardStepOf', { n: step, total: WIZARD_STEPS })}
      </p>
      {/* The step's name under the page's own title (FormPageHeader). */}
      <h2 className="font-serif text-[26px] leading-none font-normal tracking-[-0.02em]">
        {t(SONG_FORM_SECTIONS[step - 1].titleKey)}
      </h2>
      <div className="mt-1 flex gap-1">
        {SONG_FORM_SECTIONS.map((section, i) => (
          <Button
            key={section.id}
            type="button"
            variant="ghost"
            aria-label={t('wizardGoToStep', { n: i + 1 })}
            aria-current={i + 1 === step ? 'step' : undefined}
            onClick={() => onStep(i + 1)}
            className="h-11 flex-1 p-0"
          >
            {/* The bar stays 4px; the button around it is the 44pt target. */}
            <span
              className={cn(
                'block h-1 w-full rounded-sm',
                i + 1 === step
                  ? 'bg-gold-ink'
                  : i + 1 < step
                    ? 'bg-muted-foreground'
                    : 'bg-[var(--rule-2)]'
              )}
            />
          </Button>
        ))}
      </div>
    </div>
  );
};

type FooterProps = {
  step: number;
  onStep: (step: number) => void;
  formId: string;
  isPending: boolean;
  isEdit?: boolean;
  /** The last step's button; defaults to "Zapisz zmiany" (edit) or "Utwórz" (create). */
  submitLabel?: string;
  onCreate: (event: MouseEvent) => void;
};

/** Fixed Back / Next bar; the last step's primary button submits the form. */
export const SongWizardFooter = ({
  step,
  onStep,
  formId,
  isPending,
  isEdit = false,
  submitLabel,
  onCreate,
}: FooterProps) => {
  const t = useTranslations('Songs');
  const isLast = step === WIZARD_STEPS;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2.5 border-t border-border bg-card px-5 pt-3.5 pb-6 md:hidden">
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={step === 1}
        onClick={() => onStep(Math.max(1, step - 1))}
      >
        {t('wizardBack')}
      </Button>
      {isLast ? (
        // Distinct keys: reusing one <button> node let the Next click land on a
        // node that had just become type="submit", which submitted the form.
        <Button
          key="create"
          type="submit"
          size="lg"
          form={formId}
          disabled={isPending}
          onClick={onCreate}
          className="flex-1"
          data-testid="song-save-mobile"
        >
          <Check size={13} />{' '}
          {isPending
            ? t('formSavingButton')
            : (submitLabel ?? (isEdit ? t('editFormSaveButton') : t('wizardCreate')))}
        </Button>
      ) : (
        <Button
          key="next"
          type="button"
          size="lg"
          onClick={() => onStep(step + 1)}
          className="flex-1"
        >
          {t('wizardNext')} <ArrowRight size={13} />
        </Button>
      )}
    </div>
  );
};
