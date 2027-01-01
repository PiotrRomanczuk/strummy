import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
  crumbLabel: string;
  crumbHref: string;
  current: string;
  /** Title node — pass `<>Schedule a <FormTitleAccent>lesson</FormTitleAccent>.</>`. */
  title: ReactNode;
  sub?: string;
  cancelHref: string;
  cancelLabel: string;
  submitLabel: string;
  /** `id` of the `<form>` the header's submit button belongs to. */
  formId: string;
  isSaving?: boolean;
  /** Extra secondary actions rendered between Cancel and the primary button. */
  extraActions?: ReactNode;
  /** Runs before the primary submit fires (e.g. clear a "save as draft" flag). */
  onSubmitClick?: () => void;
  /** data-testid for the primary submit button. */
  submitTestId?: string;
  /** Set false when the page carries its own phone submit (a bar at the bottom). */
  showSubmitOnPhone?: boolean;
};

type PlainProps = Pick<Props, 'crumbLabel' | 'crumbHref' | 'current' | 'sub'> & {
  /** What the back chevron is called; phones only, a desktop has the breadcrumb. */
  backLabel: string;
};

/** The one gold-italic word in a form title ("Schedule a *lesson*."). */
export const FormTitleAccent = ({ children }: { children: ReactNode }) => (
  <em className="italic text-[var(--gold-2)]">{children}</em>
);

export const formSecondaryButton = {
  padding: '8px 14px',
  borderRadius: 8,
  border: '1px solid var(--rule)',
  background: 'var(--card)',
  color: 'var(--ink-2)',
  fontSize: 13,
  cursor: 'pointer',
  textDecoration: 'none',
  fontFamily: 'var(--sans)',
  display: 'inline-flex',
  alignItems: 'center',
} as const;

const CANCEL_CLASS =
  'inline-flex items-center rounded-lg text-[var(--ink-2)] no-underline max-md:-ml-2 max-md:size-11 max-md:justify-center md:border md:border-[var(--rule)] md:bg-[var(--card)] md:px-3.5 md:py-2 md:text-[13px]';

const SUBMIT_CLASS =
  'flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--ink)] px-4 text-[17px] font-medium text-[var(--paper)] disabled:cursor-wait disabled:opacity-70 md:min-h-0 md:py-2 md:text-[13px] max-md:ml-auto';

const Breadcrumb = ({ href, label, current }: Record<'href' | 'label' | 'current', string>) => {
  const tA11y = useTranslations('A11y');
  return (
    <nav
      aria-label={tA11y('breadcrumb')}
      className="mb-3.5 hidden items-center gap-2 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)] md:flex"
    >
      <Link href={href} className="text-inherit no-underline">
        {label}
      </Link>
      <ChevronRight size={11} strokeWidth={1.6} aria-hidden="true" />
      <span className="text-[var(--ink-2)]">{current}</span>
    </nav>
  );
};

/**
 * Form header. Desktop: breadcrumb, title, Cancel + submit on the right.
 * Phones (§10): a toolbar stuck under the topbar — back chevron leading, the
 * primary action trailing — with the title below it. The submit is tied to the
 * form by `form={formId}` so it can sit outside the `<form>` element.
 */
export const FormPageHeader = (props: Props) => (
  <>
    <Breadcrumb href={props.crumbHref} label={props.crumbLabel} current={props.current} />
    <div className="contents md:mb-6 md:flex md:flex-row-reverse md:flex-wrap md:items-end md:justify-between md:gap-4">
      <div className="flex gap-2.5 max-md:sticky max-md:top-14 max-md:z-20 max-md:mb-3 max-md:items-center max-md:bg-[var(--ivory)] max-md:py-1.5">
        <Link href={props.cancelHref} aria-label={props.cancelLabel} className={CANCEL_CLASS}>
          <ChevronLeft size={24} aria-hidden="true" className="md:hidden" />
          <span className="max-md:hidden">{props.cancelLabel}</span>
        </Link>
        {props.extraActions}
        <button
          type="submit"
          form={props.formId}
          disabled={props.isSaving}
          onClick={props.onSubmitClick}
          data-testid={props.submitTestId}
          className={
            props.showSubmitOnPhone === false ? `${SUBMIT_CLASS} max-md:hidden` : SUBMIT_CLASS
          }
        >
          <Check size={13} strokeWidth={2} aria-hidden="true" />
          {props.submitLabel}
        </button>
      </div>
      <div className="max-md:mb-5">
        <h1 className="m-0 font-[family-name:var(--serif)] text-[34px] leading-none font-normal tracking-[-0.02em] md:text-[40px]">
          {props.title}
        </h1>
        {props.sub && (
          <div className="mt-2 max-w-[520px] text-[17px] text-[var(--ink-3)] md:text-sm">
            {props.sub}
          </div>
        )}
      </div>
    </div>
  </>
);

/**
 * Header of a form that ends with its own Cancel and submit: only where you are
 * and the way back. On a phone the chevron and the title share one line.
 */
export const PlainFormHeader = ({ crumbLabel, crumbHref, current, sub, backLabel }: PlainProps) => (
  <div className="mb-5 md:mb-6">
    <Breadcrumb href={crumbHref} label={crumbLabel} current={current} />
    <div className="flex items-center gap-1">
      <Link
        href={crumbHref}
        aria-label={backLabel}
        className="-ml-3 inline-flex size-11 shrink-0 items-center justify-center text-[var(--ink-2)] md:hidden"
      >
        <ChevronLeft size={24} aria-hidden="true" />
      </Link>
      <h1 className="m-0 font-[family-name:var(--serif)] text-2xl leading-tight font-normal md:text-[32px]">
        {current}
      </h1>
    </div>
    {sub && <p className="mt-1 text-base text-[var(--ink-3)] md:text-sm">{sub}</p>}
  </div>
);
