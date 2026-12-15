import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { TabRow } from '@/lib/private-data/tabs.types';

import { LAB_PATH } from '../lab.helpers';
import { LabTabCards, tabSubtitle } from './LabTabList.Cards';
import { LabTabRoles } from './LabTabList.Roles';

type Props = { tabs: TabRow[] };

const DASH = '—';

/** The tab library: a table from md up, one card per tab on a phone. */
export async function LabTabList({ tabs }: Props) {
  const t = await getTranslations('Lab.tabs');
  if (tabs.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>;
  }
  return (
    <>
      <LabTabCards tabs={tabs} barsLabel={t('columnBars').toLowerCase()} />
      <div className="hidden rounded-md border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('columnTab')}</TableHead>
              <TableHead>{t('columnTracks')}</TableHead>
              <TableHead>{t('columnTuning')}</TableHead>
              <TableHead className="text-right">{t('columnTempo')}</TableHead>
              <TableHead className="text-right">{t('columnBars')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tabs.map((tab) => (
              <TableRow key={tab.sha1}>
                <TableCell className="min-w-56">
                  <Link
                    href={`${LAB_PATH}/tabs/${tab.sha1}`}
                    className="font-medium text-foreground underline-offset-2 hover:underline"
                  >
                    {tab.title || DASH}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{tabSubtitle(tab)}</span>
                </TableCell>
                <TableCell>
                  <LabTabRoles roles={tab.roles} />
                </TableCell>
                <TableCell className="font-mono text-xs">{tab.tunings.join(', ')}</TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {tab.tempo ?? DASH}
                </TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">
                  {tab.measures ?? DASH}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
