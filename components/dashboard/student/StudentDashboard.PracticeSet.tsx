import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { PracticeSetItem, StudentHomeLesson } from '@/lib/services/student-home-queries';

import { StudentPracticeRow } from './StudentDashboard.PracticeSet.Row';

type Props = {
  items: PracticeSetItem[];
  minutesToday: number;
  /** The next lesson carries the teacher and their plan note. */
  lesson: StudentHomeLesson | null;
};

/** "Today's practice" card: up to three open assignments, plus the teacher's plan note. */
export async function StudentPracticeSet({ items, minutesToday, lesson }: Props) {
  const t = await getTranslations('StudentHome');
  const goal = items.reduce((sum, i) => sum + i.minutes, 0);
  const note = lesson?.notes
    ?.split('\n')
    .find((l) => l.trim())
    ?.trim();
  const teacherFirst = (lesson?.teacher.name ?? '').split(' ')[0] || t('teacherFallback');

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex items-start justify-between gap-3 px-4 py-3.5">
        <div>
          <div className="font-medium">{t('todaysPractice')}</div>
          {items.length > 0 && (
            <div className="text-[12.5px] text-[var(--ink-4)]">
              {t('setSummary', { minutes: goal, count: items.length })}
            </div>
          )}
        </div>
        {items.length > 0 && (
          <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
            {goal > 0
              ? t('todayProgress', { done: minutesToday, goal })
              : t('todayProgressNoGoal', { done: minutesToday })}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="border-t border-[var(--rule)] px-4 py-4">
          <p className="m-0 text-[13px] text-[var(--ink-3)]">{t('emptyPractice')}</p>
          <Button asChild variant="secondary" size="sm" className="mt-3">
            <Link href="/dashboard/songs">{t('songLibrary')}</Link>
          </Button>
        </div>
      ) : (
        items.map((item) => <StudentPracticeRow key={item.assignmentId} item={item} />)
      )}

      {note && (
        <div className="border-t border-dashed border-[var(--gold-dim)] bg-[var(--rule-2)] px-4 py-2.5 text-[12px] leading-[1.45] text-[var(--ink-3)]">
          <span className="font-medium text-[var(--ink-2)]">
            {t('teacherNote', { name: teacherFirst })}
          </span>{' '}
          <em>{t('quote', { text: note })}</em>
        </div>
      )}
    </Card>
  );
}
