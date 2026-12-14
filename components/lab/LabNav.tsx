import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

import { LAB_PATH } from './lab.helpers';

const SECTIONS = [
  { id: 'sources', href: LAB_PATH },
  { id: 'songs', href: `${LAB_PATH}/songs` },
  { id: 'tabs', href: `${LAB_PATH}/tabs` },
] as const;

type Props = { active: (typeof SECTIONS)[number]['id'] };

export async function LabNav({ active }: Props) {
  const t = await getTranslations('Lab.nav');
  return (
    <nav className="flex flex-wrap gap-2 text-sm" aria-label={t('label')}>
      {SECTIONS.map((section) => (
        <Link
          key={section.id}
          href={section.href}
          aria-current={section.id === active ? 'page' : undefined}
          className={cn(
            'rounded-full border px-3.5 py-1 transition-colors max-md:inline-flex max-md:min-h-11 max-md:items-center',
            section.id === active
              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
              : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:text-[var(--ink)]'
          )}
        >
          {t(section.id)}
        </Link>
      ))}
    </nav>
  );
}
