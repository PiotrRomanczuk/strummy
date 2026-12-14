'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { LOG_LEVELS } from './system-logs.helpers';

const ALL = 'all';

type Props = { level: string; onChange: (value: string) => void };

export const SystemLogsLevelControl = ({ level, onChange }: Props) => {
  const t = useTranslations('SystemLogs');
  return (
    <>
      <div
        role="group"
        aria-label={t('levelLabel')}
        className="hidden gap-1 rounded-lg border border-border bg-card p-0.5 md:flex"
      >
        {['', ...LOG_LEVELS].map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={level === value ? 'default' : 'ghost'}
            aria-pressed={level === value}
            onClick={() => onChange(value)}
          >
            {t(value === '' ? 'levels.all' : `levels.${value}`)}
          </Button>
        ))}
      </div>
      <Select
        value={level === '' ? ALL : level}
        onValueChange={(value) => onChange(value === ALL ? '' : value)}
      >
        <SelectTrigger aria-label={t('levelLabel')} className="w-full md:hidden">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('levels.allLevels')}</SelectItem>
          {LOG_LEVELS.map((value) => (
            <SelectItem key={value} value={value}>
              {t(`levels.${value}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
};
