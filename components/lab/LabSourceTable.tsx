import { getTranslations } from 'next-intl/server';

import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import type { SourcePage } from '@/lib/private-data/private-data.types';

import { formatCell } from './lab.helpers';
import { LabRowDialog } from './LabRowDialog';

type Props = { result: SourcePage; sourceLabel?: string };

/** Columns shown on the one meta line of a collapsed (phone) row. */
const MOBILE_COLUMNS = 3;

/** A page of raw source rows: every column, one line per cell, the full row behind the row number. */
export async function LabSourceTable({ result, sourceLabel }: Props) {
  const t = await getTranslations('Lab');
  const template = `64px repeat(${result.columns.length}, minmax(0, 1fr))`;
  const columns = [{ label: '#' }, ...result.columns.map((column) => ({ label: column }))];
  return (
    <DataList
      columns={columns}
      template={template}
      empty={<p className="text-center text-sm text-muted-foreground">{t('empty')}</p>}
    >
      {result.rows.map((row, index) => {
        const number = result.rowNumbers[index] + 1;
        const meta = result.columns
          .slice(0, MOBILE_COLUMNS)
          .map((column) => `${column}: ${formatCell(row[column])}`)
          .join(' · ');
        return (
          <DataListRow key={number} template={template} mobileMeta={meta}>
            <DataListTitle>
              <LabRowDialog
                title={
                  sourceLabel
                    ? t('rowOf', { source: sourceLabel, number })
                    : t('rowDetails', { number })
                }
                trigger={String(number)}
                value={row}
              />
            </DataListTitle>
            {result.columns.map((column) => (
              <DataListCell key={column} mono>
                {formatCell(row[column])}
              </DataListCell>
            ))}
          </DataListRow>
        );
      })}
    </DataList>
  );
}
