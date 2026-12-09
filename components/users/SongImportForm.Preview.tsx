import { useTranslations } from 'next-intl';

import { StatusBadge } from '@/components/shared/StatusBadge';
import type { CsvSongRow } from '@/schemas/CsvSongImportSchema';

import { countRoutes } from './song-import.helpers';

/** Live preview of the pasted list (design v2 4a): title, author, date or "no date", and where the row goes. */
export const SongImportPreview = ({ rows }: { rows: CsvSongRow[] }) => {
  const t = useTranslations('SongImport');

  if (rows.length === 0) return <p className="text-[13px] text-[var(--ink-3)]">{t('emptyHint')}</p>;

  const { lessons, repertoire } = countRoutes(rows);
  return (
    <section className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-[var(--rule)] px-4 py-3">
        <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">
          {t('previewTitle', { count: rows.length })}
        </h2>
        <span className="text-[13px] text-[var(--ink-3)]">
          {t('routes', { lessons, repertoire })}
        </span>
      </header>
      <ul>
        {rows.map((row, index) => (
          <li
            key={index}
            className="grid grid-cols-1 items-center gap-1 border-b border-[var(--rule)] px-4 py-2.5 last:border-b-0 min-[480px]:grid-cols-[1fr_110px_auto] min-[480px]:gap-3"
          >
            <div className="min-w-0">
              <i className="font-serif text-[15px] text-[var(--ink)]">{row.title}</i>
              {row.author && (
                <span className="ml-2 text-[13px] text-[var(--ink-3)]">{row.author}</span>
              )}
            </div>
            {row.date ? (
              <span className="font-mono text-[12px] text-[var(--ink-2)]">{row.date}</span>
            ) : (
              <span className="text-[13px] text-[var(--ink-3)]">{t('noDate')}</span>
            )}
            <StatusBadge
              status={row.date ? 'lesson' : 'repertoire'}
              tone={row.date ? 'info' : 'neutral'}
              labelMap={{ lesson: t('badgeLesson'), repertoire: t('badgeRepertoire') }}
              className="justify-self-start"
            />
          </li>
        ))}
      </ul>
    </section>
  );
};
