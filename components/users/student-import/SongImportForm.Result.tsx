import { useTranslations } from 'next-intl';

import type { CsvSongImportResult, CsvSongImportRowResult } from '@/schemas/CsvSongImportSchema';

import { matchLabelKey, rowErrorParts } from './song-import.helpers';

export type ImportMode = 'check' | 'import';

const MATCH_TONE = {
  matched: 'text-[var(--success)]',
  low_confidence: 'text-[var(--gold-2)]',
  new: 'text-[var(--info)]',
} as const;

const ALERT = 'rounded-lg border px-3.5 py-2.5 text-[13px]';
const OK = `${ALERT} border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]`;
const DANGER = `${ALERT} border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]`;

const ResultRow = ({ row, mode }: { row: CsvSongImportRowResult; mode: ImportMode }) => {
  const t = useTranslations('SongImport');
  const error = row.error ? rowErrorParts(row.error) : null;
  const matchKey = matchLabelKey(row.matchStatus);
  const okLabel = mode === 'check' ? t('rowChecked') : t('rowAdded');

  return (
    <li className="grid grid-cols-1 items-center gap-1 border-b border-[var(--rule)] px-4 py-2.5 last:border-b-0 min-[480px]:grid-cols-[1fr_190px_90px] min-[480px]:gap-3">
      <div className="min-w-0">
        <i className="font-serif text-[15px] text-[var(--ink)]">{row.title}</i>
        {error && (
          <div className="text-[13px] text-[var(--danger)]">
            {error.key ? t('invalidDate', { date: error.date }) : error.text}
          </div>
        )}
      </div>
      {row.success ? (
        <span className={`text-[13px] ${MATCH_TONE[matchKey]}`}>{t(`match.${matchKey}`)}</span>
      ) : (
        <span className="text-[13px] text-[var(--ink-3)]">—</span>
      )}
      <span
        className={`text-[13px] min-[480px]:text-right ${row.success ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}
      >
        {row.success ? okLabel : t('rowFailed')}
      </span>
    </li>
  );
};

const Tiles = ({ summary }: { summary: NonNullable<CsvSongImportResult['summary']> }) => {
  const t = useTranslations('SongImport');
  const tiles = [
    { key: 'lessons', value: summary.lessonsCreated },
    { key: 'matched', value: summary.songsMatched },
    { key: 'created', value: summary.songsCreated },
    { key: 'repertoire', value: summary.repertoireAdded },
    { key: 'errors', value: summary.errors },
  ] as const;

  return (
    <dl className="m-0 grid grid-cols-2 gap-3 min-[480px]:grid-cols-5">
      {tiles.map(({ key, value }) => {
        const isBad = key === 'errors' && value > 0;
        return (
          <div
            key={key}
            className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-3.5 py-3"
          >
            <dt
              className={`font-mono text-[11px] uppercase tracking-[0.1em] ${isBad ? 'text-[var(--danger)]' : 'text-[var(--ink-4)]'}`}
            >
              {t(`tiles.${key}`)}
            </dt>
            <dd
              className={`m-0 mt-1 font-serif text-[28px] font-medium ${isBad ? 'text-[var(--danger)]' : 'text-[var(--ink)]'}`}
            >
              {value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
};

/**
 * What the server answered (design v2 4b). After an import: the "done" bar, tiles and the list. After "Check": the
 * same list without the tiles and with a note that nothing was saved. A server error replaces all of it.
 */
export const SongImportResult = ({
  result,
  mode,
}: {
  result: CsvSongImportResult;
  mode: ImportMode;
}) => {
  const t = useTranslations('SongImport');

  if (result.error)
    return (
      <p role="alert" className={`m-0 ${DANGER}`}>
        {t(mode === 'check' ? 'checkFailed' : 'importFailed', { error: result.error })}
      </p>
    );

  return (
    <div className="flex flex-col gap-4">
      <p role="status" className={`m-0 font-semibold ${OK}`}>
        {t(mode === 'check' ? 'checkDone' : 'importDone')}
      </p>
      {mode === 'import' && result.summary && <Tiles summary={result.summary} />}
      {result.results && result.results.length > 0 && (
        <ul className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
          {result.results.map((row, index) => (
            <ResultRow key={`${row.rowIndex}-${index}`} row={row} mode={mode} />
          ))}
        </ul>
      )}
    </div>
  );
};
