'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export type LessonContentTab = 'edit' | 'preview';

interface TabsProps {
  tab: LessonContentTab;
  onChange: (tab: LessonContentTab) => void;
}

/** Segmented "Edit / Preview" switch (design v2 3a). */
export function TheoryLessonTabs({ tab, onChange }: TabsProps) {
  const t = useTranslations('Theory');
  const tabs: { id: LessonContentTab; label: string }[] = [
    { id: 'edit', label: t('lessonFormTabEdit') },
    { id: 'preview', label: t('lessonFormTabPreview') },
  ];

  return (
    <div role="tablist" className="inline-flex rounded-lg bg-muted p-0.5">
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          aria-controls="lesson-content-panel"
          onClick={() => onChange(id)}
          className={cn(
            'rounded-md px-3 py-1 text-sm font-medium text-muted-foreground transition-colors',
            tab === id && 'bg-card text-foreground shadow-sm'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
