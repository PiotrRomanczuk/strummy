'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { studentTabHref, type StudentTabKey } from './student-detail-tab.helpers';

export type StudentTabItem = { key: StudentTabKey; label: string; count?: number };

type Props = {
  tabs: readonly StudentTabItem[];
  active: StudentTabKey;
  onSelect: (key: StudentTabKey) => void;
  ariaLabel: string;
};

/** Design v2 1f: on a phone the tabs are pills (44 px tall, the touch minimum), the open one filled with ink. */
const PHONE_PILL =
  'max-md:!m-0 max-md:!gap-1 max-md:min-h-11 max-md:shrink-0 max-md:!rounded-full max-md:!border max-md:!border-[var(--rule)] max-md:!bg-[var(--card)] max-md:!px-3.5 max-md:!py-0 max-md:!text-[13px] max-md:!text-[var(--ink-2)]';
const PHONE_PILL_ACTIVE =
  'max-md:!border-[var(--ink)] max-md:!bg-[var(--ink)] max-md:!font-semibold max-md:!text-[var(--paper)]';

/**
 * Tab strip of the student card; scrolls sideways on a phone (`.ui-tabs`).
 * Each tab is a link to `?tab=<key>` (the active tab lives in the address).
 */
export const StudentDetailTabs = ({ tabs, active, onSelect, ariaLabel }: Props) => {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();

  return (
    <div
      className="ui-tabs max-md:!mb-4 max-md:!gap-2 max-md:!border-b-0 max-md:pb-1"
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab) => (
        <Button
          key={tab.key}
          asChild
          variant="ghost"
          className={cn(
            'ui-tab h-auto rounded-none hover:bg-transparent',
            PHONE_PILL,
            active === tab.key && 'is-active',
            active === tab.key && PHONE_PILL_ACTIVE
          )}
        >
          <Link
            href={studentTabHref(pathname, searchParams?.toString() ?? '', tab.key)}
            scroll={false}
            onClick={(event) => {
              // Plain click: history push through the hook; modified clicks open the link as usual.
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              onSelect(tab.key);
            }}
            role="tab"
            aria-selected={active === tab.key}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ui-tab-count max-md:!bg-transparent max-md:!p-0 max-md:!font-[family-name:var(--sans)] max-md:!text-[13px] max-md:!text-inherit max-md:before:content-['·_']">
                {tab.count}
              </span>
            )}
          </Link>
        </Button>
      ))}
    </div>
  );
};
