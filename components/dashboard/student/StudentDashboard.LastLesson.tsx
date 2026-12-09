import Link from 'next/link';
import { Check } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { HomeworkItem, StudentLastLesson } from '@/lib/services/student-home-queries';

import { dateLocaleFor } from './student-home.helpers';

type Props = { lesson: StudentLastLesson | null; homework: HomeworkItem[] };

const EYEBROW =
  'font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase';

const HomeworkRow = ({
  item,
  doneLabel,
  daysLabel,
}: {
  item: HomeworkItem;
  doneLabel: string;
  daysLabel: string;
}) => (
  <div className="flex items-center gap-2 py-1">
    <span
      aria-hidden="true"
      className={cn(
        'grid size-5 flex-none place-items-center rounded-full border-[1.5px]',
        item.isDone ? 'border-[var(--success)] bg-[var(--success)]' : 'border-[var(--ink-4)]'
      )}
    >
      {item.isDone && <Check size={11} className="text-white" strokeWidth={2.8} />}
    </span>
    <span
      className={cn(
        'min-w-0 flex-1 text-[13px]',
        item.isDone && 'text-[var(--ink-4)] line-through'
      )}
    >
      {item.task}
    </span>
    <span
      className={cn(
        'font-[family-name:var(--mono)] text-[12px]',
        item.isDone ? 'text-[var(--success)]' : 'text-[var(--ink-4)]'
      )}
    >
      {item.isDone ? doneLabel : daysLabel}
    </span>
  </div>
);

/** "Last lesson · recap": the teacher's notes as a pull-quote, then that lesson's homework. */
export async function StudentLastLessonCard({ lesson, homework }: Props) {
  const [t, locale] = await Promise.all([getTranslations('StudentHome'), getLocale()]);
  const when = lesson
    ? new Date(lesson.scheduledAt).toLocaleDateString(dateLocaleFor(locale), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
    : null;

  return (
    <Card className="gap-0 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={EYEBROW}>{t('lastLessonRecap')}</div>
          {when && <div className="text-[12.5px] text-[var(--ink-4)]">{when}</div>}
        </div>
        {lesson && (
          <Link
            href={`/dashboard/lessons/${lesson.id}`}
            className="text-[12.5px] whitespace-nowrap text-gold-ink hover:underline"
          >
            {t('openLesson')}
          </Link>
        )}
      </div>

      {!lesson ? (
        <p className="m-0 mt-2 text-[13px] text-[var(--ink-3)]">{t('noLessonRecapYet')}</p>
      ) : (
        <>
          <div
            className={cn(
              'mt-2 border-l-2 border-[var(--gold)] pl-3.5 font-[family-name:var(--serif)] text-[17px] leading-[1.5] whitespace-pre-line italic',
              !lesson.notes && 'text-[var(--ink-4)]'
            )}
          >
            {lesson.notes ? t('quote', { text: lesson.notes.trim() }) : t('noRecap')}
          </div>
          <div className={cn(EYEBROW, 'mt-3')}>{t('homework')}</div>
          <div className="mt-1">
            {homework.length === 0 ? (
              <div className="text-[12.5px] text-[var(--ink-4)]">{t('noHomework')}</div>
            ) : (
              homework.map((h) => (
                <HomeworkRow
                  key={h.id}
                  item={h}
                  doneLabel={t('done')}
                  daysLabel={t('daysOf7', { days: h.daysPracticed })}
                />
              ))
            )}
          </div>
        </>
      )}
    </Card>
  );
}
