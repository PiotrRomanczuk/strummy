'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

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
        <Button
          key={id}
          type="button"
          role="tab"
          size="sm"
          variant={tab === id ? 'secondary' : 'ghost'}
          aria-selected={tab === id}
          aria-controls="lesson-content-panel"
          onClick={() => onChange(id)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
