'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

type Props = { count: number; title: string; children: ReactNode };

/** Phone form of the comparison: a sticky button that opens the table as a sheet from the bottom. */
export function RepertoireStatsCompareSheet({ count, title, children }: Props) {
  const t = useTranslations('RepertoireStats.compare');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="md:hidden">
      <div className="sticky bottom-20 z-20 mt-4 flex justify-center">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-[var(--ink)] px-5 text-[14px] font-medium text-[var(--paper)] shadow-lg"
        >
          {t('show', { count })}
        </button>
      </div>
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          <div className="max-h-[70vh] overflow-y-auto px-4 pb-6">{children}</div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
