'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ContentPlatform, ContentPostStatus } from '@/types/ContentPost';

const PLATFORMS: { v: ContentPlatform; l: string }[] = [
  { v: 'tiktok', l: 'TikTok' },
  { v: 'instagram', l: 'Instagram' },
  { v: 'youtube_shorts', l: 'YouTube Shorts' },
];

const STATUSES = [
  { v: 'planned', labelKey: 'productionStatusPlanned' },
  { v: 'scheduled', labelKey: 'productionStatusScheduled' },
  { v: 'published', labelKey: 'productionStatusPublished' },
  { v: 'archived', labelKey: 'productionStatusArchived' },
  { v: 'failed', labelKey: 'productionStatusFailed' },
] as const satisfies readonly { v: ContentPostStatus; labelKey: string }[];

interface Props {
  platform: ContentPlatform;
  status: ContentPostStatus;
  onPlatformChange: (platform: ContentPlatform) => void;
  onStatusChange: (status: ContentPostStatus) => void;
}

export function PostFormSelects({ platform, status, onPlatformChange, onStatusChange }: Props) {
  const t = useTranslations('Songs');
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label>{t('productionPlatformLabel')}</Label>
        <Select value={platform} onValueChange={(v) => onPlatformChange(v as ContentPlatform)}>
          <SelectTrigger>
            <SelectValue placeholder={t('productionSelectPlatformPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((p) => (
              <SelectItem key={p.v} value={p.v}>
                {p.l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label>{t('productionStatusLabel')}</Label>
        <Select value={status} onValueChange={(v) => onStatusChange(v as ContentPostStatus)}>
          <SelectTrigger>
            <SelectValue placeholder={t('productionSelectStatusPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s.v} value={s.v}>
                {t(s.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
