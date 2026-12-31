import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { FOR_TEACHERS_PHONE } from '../teacher-lead-form.constants';
import { CONTAINER, FOCUS } from './for-teachers-page.styles';

const LINK = `inline-flex min-h-11 min-w-11 items-center rounded-lg text-[var(--ink-2)] no-underline hover:underline ${FOCUS}`;

export const Footer = () => {
  const t = useTranslations('ForTeachers.contact');

  return (
    <footer className="border-t border-[var(--rule)] bg-[var(--paper)] py-2 lg:col-start-1 lg:row-start-6">
      <div
        className={cn(
          CONTAINER,
          'flex flex-wrap items-center justify-between gap-x-5 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-3)]'
        )}
      >
        {FOR_TEACHERS_PHONE && (
          <a href={`tel:${FOR_TEACHERS_PHONE.replace(/\s/g, '')}`} className={LINK}>
            {t('call')} {FOR_TEACHERS_PHONE}
          </a>
        )}
        <span className="ml-auto flex gap-5">
          <Link href="/beta" className={LINK}>
            {t('beta')}
          </Link>
          <Link href="/privacy" className={LINK}>
            {t('privacy')}
          </Link>
        </span>
      </div>
    </footer>
  );
};
