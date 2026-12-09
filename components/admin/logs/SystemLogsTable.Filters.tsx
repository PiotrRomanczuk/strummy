'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { LOG_LEVELS } from './system-logs.helpers';

const CONTROL =
  'min-h-11 rounded-md border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--ink)] md:min-h-0';

type Props = { level: string; prefix: string };

export const SystemLogsFilters = ({ level, prefix }: Props) => {
  const t = useTranslations('SystemLogs');
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(prefix);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hasFilter = level !== '' || prefix !== '' || text !== '';

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (next: { level: string; prefix: string }) => {
    const params = new URLSearchParams();
    if (next.level) params.set('level', next.level);
    if (next.prefix) params.set('prefix', next.prefix);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  const onText = (value: string) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ level, prefix: value.trim() }), 350);
  };

  const clear = () => {
    clearTimeout(timer.current);
    setText('');
    apply({ level: '', prefix: '' });
  };

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={t('levelLabel')}
          className="hidden rounded-md border border-[var(--rule)] bg-[var(--card)] p-0.5 md:flex"
        >
          {['', ...LOG_LEVELS].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={level === value}
              onClick={() => apply({ level: value, prefix: text.trim() })}
              className={cn(
                'rounded px-3 py-1.5 text-[12px]',
                level === value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--ink-3)]'
              )}
            >
              {t(value === '' ? 'levels.all' : `levels.${value}`)}
            </button>
          ))}
        </div>
        <select
          aria-label={t('levelLabel')}
          value={level}
          onChange={(e) => apply({ level: e.target.value, prefix: text.trim() })}
          className={cn(CONTROL, 'w-full md:hidden')}
        >
          <option value="">{t('levels.allLevels')}</option>
          {LOG_LEVELS.map((value) => (
            <option key={value} value={value}>
              {t(`levels.${value}`)}
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label={t('prefixLabel')}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder={t('prefixPlaceholder')}
          className={cn(
            CONTROL,
            'w-full font-[family-name:var(--mono)] md:w-auto md:min-w-[240px] md:flex-1'
          )}
        />
        {hasFilter && (
          <button
            type="button"
            onClick={clear}
            className="min-h-11 px-2 text-[13px] text-[var(--gold-2)] md:min-h-0"
          >
            {t('clear')}
          </button>
        )}
      </div>
      <p className="mt-2 text-[12px] text-[var(--ink-4)]">{t('prefixHint')}</p>
    </div>
  );
};
