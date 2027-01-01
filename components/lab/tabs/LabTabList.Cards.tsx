import Link from 'next/link';

import { Card } from '@/components/ui/card';
import type { TabRow } from '@/lib/private-data/tabs.types';

import { LAB_PATH } from '../lab.helpers';
import { LabTabRoles } from './LabTabList.Roles';

const DASH = '—';

/** Subtitle line shared by the card and the table row: artist · format · exercise topic. */
export function tabSubtitle(tab: TabRow): string {
  return [tab.artist, tab.format, tab.exercise?.topic].filter(Boolean).join(' · ');
}

/** One card per tab, for a phone. */
export function LabTabCards({ tabs, barsLabel }: { tabs: TabRow[]; barsLabel: string }) {
  return (
    <ul className="space-y-2 md:hidden">
      {tabs.map((tab) => {
        const numbers = [
          tab.tunings.join(', '),
          tab.tempo && `${tab.tempo} bpm`,
          tab.measures && `${tab.measures} ${barsLabel}`,
        ].filter(Boolean);
        return (
          <li key={tab.sha1}>
            <Card className="gap-2 p-3">
              <Link
                href={`${LAB_PATH}/tabs/${tab.sha1}`}
                className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-2 hover:underline"
              >
                {tab.title || DASH}
              </Link>
              <span className="text-xs text-muted-foreground">{tabSubtitle(tab)}</span>
              <LabTabRoles roles={tab.roles} />
              <p className="font-mono text-xs text-muted-foreground tabular-nums">
                {numbers.join(' · ') || DASH}
              </p>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
