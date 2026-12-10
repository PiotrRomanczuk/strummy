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

/**
 * Tab strip of the student card; scrolls sideways on a phone (`.ui-tabs`).
 * Each tab is a link to `?tab=<key>` (the active tab lives in the address).
 */
export const StudentDetailTabs = ({ tabs, active, onSelect, ariaLabel }: Props) => {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();

  return (
    <div className="ui-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <Button
          key={tab.key}
          asChild
          variant="ghost"
          className={cn(
            'ui-tab h-auto rounded-none hover:bg-transparent',
            active === tab.key && 'is-active'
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
            {tab.count !== undefined && <span className="ui-tab-count">{tab.count}</span>}
          </Link>
        </Button>
      ))}
    </div>
  );
};
