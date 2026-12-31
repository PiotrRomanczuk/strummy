'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';

import { DEMO_HREF, FOR_TEACHERS_DEMO_OFFERED } from './teacher-lead-form.constants';

export const TeacherLeadSuccess = () => {
  const t = useTranslations('ForTeachers.success');

  return (
    <div
      data-testid="lead-success"
      role="status"
      className="flex flex-col items-center gap-2.5 px-2 py-7 text-center"
    >
      <span className="mb-1 flex size-[52px] items-center justify-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]">
        <Check className="size-6" aria-hidden />
      </span>
      <h2 className="font-[family-name:var(--serif)] text-[20px] font-normal">{t('heading')}</h2>
      <p className="max-w-[380px] text-[13.5px] leading-relaxed text-[var(--ink-3)]">{t('body')}</p>
      {FOR_TEACHERS_DEMO_OFFERED && (
        <Link
          href={DEMO_HREF}
          className="mt-2 inline-flex min-h-11 items-center rounded-lg bg-[var(--ink)] px-4 text-[13.5px] font-medium text-[var(--paper)] no-underline hover:bg-[var(--ink-2)]"
        >
          {t('backToDemo')}
        </Link>
      )}
    </div>
  );
};
