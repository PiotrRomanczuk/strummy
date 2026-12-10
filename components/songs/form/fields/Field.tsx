'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { FieldMessage, Label } from '@/components/ui/label';

type Props = {
  label: string;
  error?: string;
  /** Kept for callers; the form marks required fields instead. */
  optional?: boolean;
  required?: boolean;
  /** Helper line under the control. */
  hint?: string;
  /** Links the label to the control and the error message to its field. */
  fieldId?: string;
  /** When the field already holds a usable http(s) URL, pass it here to render
   * an "open" affordance in the label row. Callers must sanitise via
   * `openableHref` — this component trusts what it is given. */
  openHref?: string;
  /** Extra controls on the right of the label row (e.g. Generate / Enhance). */
  labelAction?: ReactNode;
  children: ReactNode;
};

/** Design v2 field: mono-caps label with a red star, the control, then hint or error. */
export const Field = ({
  label,
  error,
  required,
  hint,
  fieldId,
  openHref,
  labelAction,
  children,
}: Props) => {
  const t = useTranslations('Songs');

  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label
          variant="field"
          htmlFor={fieldId}
          className="ui-field-label"
          data-required={required ? t('formRequiredSuffix') : undefined}
        >
          {label}
          {required && (
            <span className="ui-field-star text-destructive" aria-hidden="true">
              *
            </span>
          )}
        </Label>
        <span className="flex items-center gap-2.5">
          {openHref && (
            <a
              href={openHref}
              target="_blank"
              rel="noopener noreferrer"
              title={openHref}
              // 44pt tall on phones without moving the label row: the
              // negative margin gives the extra height back to the layout.
              className="font-mono text-[11px] tracking-[0.12em] text-gold-ink uppercase underline decoration-[var(--gold-dim)] underline-offset-[3px] max-md:-my-[14px] max-md:inline-flex max-md:min-h-11 max-md:items-center"
            >
              {t('formOpenLinkLabel')} ↗
            </a>
          )}
          {labelAction}
        </span>
      </div>
      {children}
      {hint && !error && <FieldMessage className="mt-1 text-[11.5px]">{hint}</FieldMessage>}
      {error && (
        <FieldMessage
          tone="error"
          role="alert"
          id={fieldId ? `error-${fieldId}` : undefined}
          className="mt-1 text-[12px]"
        >
          {error}
        </FieldMessage>
      )}
    </div>
  );
};
