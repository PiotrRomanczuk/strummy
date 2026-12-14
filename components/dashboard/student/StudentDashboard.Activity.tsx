import { getTranslations } from 'next-intl/server';

import { Card } from '@/components/ui/card';
import { stageLabelKey, type StageKey } from '@/components/songs/SongPrimitives';
import type { HomeActivity } from '@/lib/services/student-home-repertoire-queries';

import { timeAgo } from './student-home.helpers';

/** "Activity": assignments set, stage changes and logged practice as a timeline, newest first. */
export async function StudentActivityCard({ items, now }: { items: HomeActivity[]; now: Date }) {
  const t = await getTranslations('StudentHome');
  const ts = await getTranslations('Songs');

  const describe = (a: HomeActivity): [string, string] => {
    switch (a.kind) {
      case 'assignment':
        return [
          a.actor ? t('actAssigned', { name: a.actor.split(' ')[0] }) : t('actAssignedAnon'),
          t('quote', { text: a.object }),
        ];
      case 'mastered':
        return [t('actMastered'), t('quote', { text: a.object })];
      case 'stage':
        return [
          t('actStage'),
          `${t('quote', { text: a.object })} ${t('actStageTo', { stage: ts(stageLabelKey(a.stage as StageKey)) })}`,
        ];
      default:
        return [t('actPractice'), t('actPracticeMinutes', { minutes: a.object })];
    }
  };

  return (
    <Card className="gap-0 p-4">
      <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
        {t('activity')}
      </div>
      {items.length === 0 ? (
        <div className="mt-2 text-[13px] text-[var(--ink-3)]">{t('noActivity')}</div>
      ) : (
        <ol className="m-0 mt-3 ml-1 list-none border-l border-[var(--rule)] p-0">
          {items.slice(0, 5).map((a) => {
            const [label, object] = describe(a);
            return (
              <li key={a.id} className="relative pb-3 pl-4 last:pb-0">
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-[3.5px] size-1.5 rounded-full bg-[var(--gold-2)]"
                />
                <div className="text-[13px] leading-[1.45]">
                  <span className="font-medium">{label}</span>{' '}
                  <span className="text-[var(--ink-2)]">{object}</span>
                </div>
                <div className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
                  {t('agoShort', { time: timeAgo(a.at, now) })}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
