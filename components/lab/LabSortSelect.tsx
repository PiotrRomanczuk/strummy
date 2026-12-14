'use client';

import { useTranslations } from 'next-intl';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Props = { defaultValue: 'sources' | 'name' };

/** Sort picker for the GET form of the songs list: Radix renders a hidden field named `sort`. */
export function LabSortSelect({ defaultValue }: Props) {
  const t = useTranslations('Lab.songs');
  return (
    <Select name="sort" defaultValue={defaultValue}>
      <SelectTrigger aria-label={t('sortLabel')} className="w-full sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="sources">{t('sortSources')}</SelectItem>
        <SelectItem value="name">{t('sortName')}</SelectItem>
      </SelectContent>
    </Select>
  );
}
