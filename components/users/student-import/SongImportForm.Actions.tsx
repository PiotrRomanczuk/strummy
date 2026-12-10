import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import type { ImportMode } from './SongImportForm.Result';

interface Props {
  profileHref: string;
  count: number;
  isImported: boolean;
  /** The mode being run right now, or null when idle. */
  runningMode: ImportMode | null;
  onRun: (mode: ImportMode) => void;
  onStartOver: () => void;
}

/** Buttons under the list: Import · Check · Cancel, and after an import: the profile and "Import more". */
export const SongImportActions = ({
  profileHref,
  count,
  isImported,
  runningMode,
  onRun,
  onStartOver,
}: Props) => {
  const t = useTranslations('SongImport');
  const isBlocked = count === 0 || runningMode !== null;

  if (isImported)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild>
          <Link href={profileHref}>{t('viewProfile')}</Link>
        </Button>
        <Button type="button" variant="ghost" onClick={onStartOver}>
          {t('again')}
        </Button>
      </div>
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        disabled={isBlocked}
        loading={runningMode === 'import'}
        onClick={() => onRun('import')}
      >
        {runningMode === 'import' ? t('importing') : t('importButton', { count })}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={isBlocked}
        loading={runningMode === 'check'}
        onClick={() => onRun('check')}
      >
        {t('check')}
      </Button>
      <Button asChild variant="ghost">
        <Link href={profileHref}>{t('cancel')}</Link>
      </Button>
    </div>
  );
};
