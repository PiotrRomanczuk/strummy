'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Below `lg` the composer sits folded under a button; from `lg` up it is always open. */
export const QuickAssignCollapse = ({ children }: { children: ReactNode }) => {
  const t = useTranslations('Assignments');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="min-w-0">
      <Button
        type="button"
        variant="outline"
        className="w-full justify-between lg:hidden"
        aria-expanded={isOpen}
        aria-controls="quick-assign-panel"
        onClick={() => setIsOpen((v) => !v)}
      >
        {t('quickAssignEyebrow')}
        <ChevronDown aria-hidden="true" className={cn(isOpen && 'rotate-180')} />
      </Button>
      <div id="quick-assign-panel" className={cn('mt-3 lg:mt-0 lg:block', !isOpen && 'hidden')}>
        {children}
      </div>
    </div>
  );
};
