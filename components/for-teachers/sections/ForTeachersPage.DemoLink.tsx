import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { DEMO_HREF } from '../teacher-lead-form.constants';
import { DEMO_LINK } from './for-teachers-page.styles';

// `--gold-ink` is not part of the scoped tokens, so the dark band needs its own pair.
const TONES = {
  page: { link: 'text-[var(--gold-ink)]', note: 'text-[var(--ink-3)]' },
  band: { link: 'text-[var(--gold-2)]', note: 'text-[var(--ink-2)]' },
};

/**
 * The second way in, with its promise. Placed twice: under the form on a phone,
 * inside the closing band on a desktop; CSS shows one of them.
 */
export const DemoLink = ({
  tone = 'page',
  testId,
  className,
}: {
  tone?: keyof typeof TONES;
  testId?: string;
  className?: string;
}) => {
  const t = useTranslations('ForTeachers.demo');

  return (
    <div className={className}>
      <Link href={DEMO_HREF} data-testid={testId} className={cn(DEMO_LINK, TONES[tone].link)}>
        {t('link')} →
      </Link>
      <p className={cn('mt-1 text-[13.5px] leading-relaxed', TONES[tone].note)}>{t('note')}</p>
    </div>
  );
};
