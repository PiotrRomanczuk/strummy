'use client';

import Link from 'next/link';

import { useDocumentSections } from './DocumentPage.Sections';

export type DocumentToc = {
  /** Heading of the list on wide screens. */
  label: string;
  /** Text of the collapsed list on a phone. */
  mobileLabel: string;
  items: { id: string; title: string }[];
};

type Props = DocumentToc & { other: { href: string; label: string } };

const LINK = 'block min-h-9 rounded-[7px] px-2.5 py-2 text-[13px] no-underline';

export const DocumentPageToc = ({ label, mobileLabel, items, other }: Props) => {
  const { active: scrolled, setActive } = useDocumentSections();
  const active = scrolled || items[0]?.id;
  const list = items.map((item) => (
    <a
      key={item.id}
      href={`#${item.id}`}
      aria-current={item.id === active ? 'location' : undefined}
      onClick={() => setActive(item.id)}
      className={`${LINK} ${
        item.id === active
          ? 'bg-[var(--gold-tint)] font-medium text-[var(--ink)]'
          : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
      }`}
    >
      {item.title}
    </a>
  ));

  return (
    <>
      <nav aria-label={label} className="sticky top-24 hidden self-start lg:block">
        <p className="px-2.5 pb-2 text-[12.5px] text-[var(--ink-4)]">{label}</p>
        {list}
        <div className="mt-2.5 border-t border-[var(--rule)] pt-2.5">
          <Link href={other.href} className={`${LINK} text-[var(--ink-3)]`}>
            {other.label}
          </Link>
        </div>
      </nav>

      <details className="rounded-lg border border-[var(--rule)] bg-[var(--card)] lg:hidden">
        <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[14px]">
          {mobileLabel}
        </summary>
        <nav aria-label={label} className="border-t border-[var(--rule)] p-1">
          {list}
        </nav>
      </details>
    </>
  );
};
