'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { SlidersHorizontal } from 'lucide-react';

import { Button } from '@/components/ui/button';

type Props = {
  /** "Filters" / "Filters · 2" — already translated. */
  label: string;
  activeCount: number;
  /** Phone footer (design 1c): "Clear" drops every filter, "Show N songs" closes the form. */
  clearHref: string;
  clearLabel: string;
  showLabel: string;
  children: ReactNode;
};

/**
 * Phone-only fold for the filters (design v2 1c).
 *
 * On a 390 px screen the filter rows stacked six deep above the first song, so
 * the library — the thing the page is for — started at 60% of the viewport.
 * The "Filters · N" button sits beside the search field and opens the form;
 * its footer has "Clear" and "Show N songs". From `md` up the button and the
 * footer disappear and the children always show in the toolbar row. Opens by
 * itself when a filter is already applied, so a shared or reloaded filtered URL
 * never hides why the list is short.
 */
export const SongsListFiltersDisclosure = ({
  label,
  activeCount,
  clearHref,
  clearLabel,
  showLabel,
  children,
}: Props) => {
  const [isOpen, setIsOpen] = useState(activeCount > 0);
  return (
    // `contents` makes the button and the form items of the toolbar row the
    // search field already sits in.
    <div className="contents">
      <Button
        type="button"
        variant={activeCount > 0 ? 'default' : 'secondary'}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className="md:hidden"
      >
        <SlidersHorizontal className="size-3.5" aria-hidden="true" />
        {label}
      </Button>
      <div className={`${isOpen ? 'flex' : 'hidden'} basis-full flex-col gap-3 pt-1 md:contents`}>
        {children}
        <div className="mt-1 flex gap-2 md:hidden">
          <Button variant="secondary" asChild className="flex-1">
            <Link href={clearHref}>{clearLabel}</Link>
          </Button>
          <Button type="button" className="flex-1" onClick={() => setIsOpen(false)}>
            {showLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
