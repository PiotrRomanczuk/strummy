'use client';

import { FileSpreadsheet, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { SettingsCard } from './Settings.Card';

/** A student downloads their own data: `studentId` is their profile id. */
export const SettingsDataExport = ({ studentId }: { studentId: string }) => {
  const t = useTranslations('Settings');
  const href = `/api/exports/student/${studentId}`;
  return (
    <SettingsCard eyebrow={t('exportCardEyebrow')} title={t('exportCardTitle')}>
      <div className="flex flex-col gap-3 px-[18px] py-4">
        <p className="m-0 text-[13px] leading-relaxed text-[var(--ink-3)]">
          {t('exportCardDescription')}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="secondary">
            <a href={`${href}?format=pdf`} download>
              <FileText aria-hidden="true" /> {t('exportPdfButton')}
            </a>
          </Button>
          <Button asChild variant="secondary">
            <a href={`${href}?format=xlsx`} download>
              <FileSpreadsheet aria-hidden="true" /> {t('exportXlsxButton')}
            </a>
          </Button>
        </div>
      </div>
    </SettingsCard>
  );
};
