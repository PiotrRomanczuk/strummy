'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ChapterContent } from '../reader/ChapterContent';
import { TheoryLessonTabs, type LessonContentTab } from './TheoryLessonForm.Tabs';

interface ContentProps {
  value: string;
  onChange: (value: string) => void;
}

/** Chapter body with the "Edit / Preview" switch (design v2 3a); the preview is the reader's component. */
export function TheoryLessonContent({ value, onChange }: ContentProps) {
  const t = useTranslations('Theory');
  const [tab, setTab] = useState<LessonContentTab>('edit');

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="lesson-content">{t('lessonFormContentLabel')}</Label>
        <TheoryLessonTabs tab={tab} onChange={setTab} />
      </div>
      <div id="lesson-content-panel" role="tabpanel">
        {tab === 'edit' ? (
          <Textarea
            id="lesson-content"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t('lessonFormContentPlaceholder')}
            rows={14}
            className="min-h-[220px] font-mono text-sm"
          />
        ) : (
          <div className="min-h-[220px] rounded-xl border border-border bg-card p-4">
            {value.trim() ? (
              <ChapterContent content={value} />
            ) : (
              <p className="text-sm text-muted-foreground">{t('lessonFormPreviewEmpty')}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
