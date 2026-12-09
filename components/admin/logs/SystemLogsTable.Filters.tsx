'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { useLogFilters } from './useLogFilters';
import { SystemLogsLevelControl } from './SystemLogsTable.Level';

type Props = { level: string; prefix: string };

export const SystemLogsFilters = ({ level, prefix }: Props) => {
  const t = useTranslations('SystemLogs');
  const { text, hasFilter, apply, onText, clear } = useLogFilters(level, prefix);

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <SystemLogsLevelControl
          level={level}
          onChange={(value) => apply({ level: value, prefix: text.trim() })}
        />
        <Input
          type="text"
          aria-label={t('prefixLabel')}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder={t('prefixPlaceholder')}
          className="w-full font-mono md:w-auto md:min-w-[240px] md:flex-1"
        />
        {hasFilter && (
          <Button type="button" variant="ghost" onClick={clear}>
            {t('clear')}
          </Button>
        )}
      </div>
      <p className="mt-2 text-[12px] text-[var(--ink-4)]">{t('prefixHint')}</p>
    </div>
  );
};
