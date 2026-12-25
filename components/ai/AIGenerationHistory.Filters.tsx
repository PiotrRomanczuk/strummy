'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Star } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { GENERATION_TYPE_LABELS, type AIGenerationType } from '@/types/ai-generation';
import { generationTypeLabel } from './ai-generation.i18n';

export const SEARCH_DEBOUNCE_MS = 300;

interface FiltersProps {
  typeFilter?: AIGenerationType;
  isStarred?: boolean;
  search?: string;
  onTypeChange: (type: AIGenerationType | undefined) => void;
  onStarredChange: (starred: boolean | undefined) => void;
  onSearchChange: (search: string) => void;
}

export function AIGenerationHistoryFilters({
  typeFilter,
  isStarred,
  search,
  onTypeChange,
  onStarredChange,
  onSearchChange,
}: FiltersProps) {
  const t = useTranslations('AI');
  const [value, setValue] = useState(search ?? '');

  // Follow the applied search (e.g. "Wyczyść filtry" resets it from outside).
  /* eslint-disable react-hooks/set-state-in-effect -- mirrors an externally reset prop */
  useEffect(() => setValue(search ?? ''), [search]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Query the server 300 ms after the last keystroke, not on every character.
  useEffect(() => {
    if (value === (search ?? '')) return;
    const timer = setTimeout(() => onSearchChange(value), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value, search, onSearchChange]);

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input
        placeholder={t('historyFiltersSearchPlaceholder')}
        aria-label={t('historyFiltersSearchPlaceholder')}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="sm:max-w-[320px] sm:grow"
      />
      <div className="flex items-center gap-2">
        <Select
          value={typeFilter ?? 'all'}
          onValueChange={(v) => onTypeChange(v === 'all' ? undefined : (v as AIGenerationType))}
        >
          <SelectTrigger
            aria-label={t('historyFiltersAllTypesPlaceholder')}
            className="min-w-0 grow sm:w-[200px] sm:grow-0"
          >
            <SelectValue placeholder={t('historyFiltersAllTypesPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('historyFiltersAllTypesOption')}</SelectItem>
            {Object.keys(GENERATION_TYPE_LABELS).map((key) => (
              <SelectItem key={key} value={key}>
                {generationTypeLabel(key as AIGenerationType, t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={isStarred ? 'default' : 'outline'}
          aria-pressed={Boolean(isStarred)}
          aria-label={t('historyFiltersStarredButton')}
          onClick={() => onStarredChange(isStarred ? undefined : true)}
          className="shrink-0 gap-1.5"
        >
          <Star className={`size-4 ${isStarred ? 'fill-current' : ''}`} />
          <span className="max-sm:sr-only">{t('historyFiltersStarredButton')}</span>
        </Button>
      </div>
    </div>
  );
}
