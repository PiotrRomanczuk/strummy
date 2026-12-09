'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  buildIncomeCsv,
  incomeFileName,
  type IncomeRow,
} from '@/lib/services/billing/teacher-finance-views.helpers';

import { LINK_BTN } from './teacher-finance.styles';
import { useMethodLabel } from './useMethodLabel';

type Props = { rows: IncomeRow[]; month: string };

/** Downloads exactly the rows on screen as a CSV, built in the browser. */
export const TeacherFinanceCsvButton = ({ rows, month }: Props) => {
  const t = useTranslations('TeacherFinance');
  const methodLabel = useMethodLabel();
  const [hasFailed, setHasFailed] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  const download = () => {
    try {
      const header = [
        t('colPaidOn'),
        t('colStudent'),
        t('colSale'),
        t('csvAmount'),
        t('csvMethod'),
      ];
      const blob = new Blob([buildIncomeCsv(rows, header, methodLabel)], {
        type: 'text/csv;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = linkRef.current;
      if (!link) throw new Error('download link missing');
      link.href = url;
      link.download = incomeFileName(month);
      link.click();
      URL.revokeObjectURL(url);
      setHasFailed(false);
    } catch {
      setHasFailed(true);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <a ref={linkRef} className="hidden" aria-hidden="true" tabIndex={-1} />
      <button type="button" className={LINK_BTN} onClick={download} disabled={rows.length === 0}>
        {t('exportCsv')}
      </button>
      {hasFailed && (
        <p role="alert" className="m-0 text-xs text-[var(--danger)]">
          {t('exportError')}
        </p>
      )}
    </div>
  );
};
