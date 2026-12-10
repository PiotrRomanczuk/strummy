'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { importCsvSongs } from '@/app/actions/import-csv-songs';
import { Textarea } from '@/components/ui/textarea';
import type { CsvSongImportResult } from '@/schemas/CsvSongImportSchema';

import { SongImportActions } from './SongImportForm.Actions';
import { SongImportPreview } from './SongImportForm.Preview';
import { SongImportResult, type ImportMode } from './SongImportForm.Result';
import { parseSongList } from './song-import.helpers';

type Props = { studentId: string; studentName: string };
type Outcome = { mode: ImportMode; result: CsvSongImportResult };

/**
 * Import of a student's songs from a pasted list (design v2 4a/4b): live preview, "Check" (matches the list with the
 * library and saves nothing: `validateOnly`), then "Import".
 */
export const SongImportForm = ({ studentId, studentName }: Props) => {
  const t = useTranslations('SongImport');
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [pending, startTransition] = useTransition();
  const [pendingMode, setPendingMode] = useState<ImportMode>('import');

  const rows = parseSongList(text);
  const isEmpty = rows.length === 0;
  const isImported = outcome?.mode === 'import' && !outcome.result.error;
  const profileHref = `/dashboard/users/${studentId}`;

  const run = (mode: ImportMode) => {
    if (isEmpty) return;
    setOutcome(null);
    setPendingMode(mode);
    startTransition(async () => {
      const result = await importCsvSongs({
        studentId,
        rows,
        validateOnly: mode === 'check',
        repertoireOnly: false,
      });
      setOutcome({ mode, result });
    });
  };

  const startOver = () => {
    setText('');
    setOutcome(null);
  };

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
      <div className="mx-auto flex max-w-[760px] flex-col gap-4">
        <Link
          href={profileHref}
          className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)] no-underline"
        >
          ← {studentName}
        </Link>
        <header>
          <h1 className="m-0 font-serif text-[40px] font-normal italic tracking-[-0.02em]">
            {t('title')}
          </h1>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ink-3)]">
            {t.rich('intro', { b: (chunks) => <b className="text-[var(--ink-2)]">{chunks}</b> })}
          </p>
        </header>

        {isImported ? (
          <SongImportResult mode="import" result={outcome.result} />
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="song-import-list"
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-4)]"
              >
                {t('listLabel')}
              </label>
              <Textarea
                id="song-import-list"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setOutcome(null);
                }}
                rows={10}
                placeholder={t('placeholder')}
                className="bg-[var(--paper)] font-mono text-[13px]"
              />
            </div>
            {outcome ? (
              <SongImportResult mode={outcome.mode} result={outcome.result} />
            ) : (
              <SongImportPreview rows={rows} />
            )}
          </>
        )}

        <SongImportActions
          profileHref={profileHref}
          count={rows.length}
          isImported={isImported}
          runningMode={pending ? pendingMode : null}
          onRun={run}
          onStartOver={startOver}
        />
      </div>
    </div>
  );
};
