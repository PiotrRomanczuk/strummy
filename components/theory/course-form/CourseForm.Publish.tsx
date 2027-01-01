'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

interface PublishRowProps {
  isPublished: boolean;
  onChange: (isPublished: boolean) => void;
}

/** "Publish course" switch with the draft/visible caption (design v2 3a). */
export function CoursePublishRow({ isPublished, onChange }: PublishRowProps) {
  const t = useTranslations('Theory');

  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
      <div>
        <Label htmlFor="course-published" className="text-sm">
          {t('courseFormPublishLabel')}
        </Label>
        <p className="text-xs text-muted-foreground">
          {isPublished ? t('courseFormPublishHint') : t('courseFormDraftHint')}
        </p>
      </div>
      <Switch id="course-published" checked={isPublished} onCheckedChange={onChange} />
    </div>
  );
}
