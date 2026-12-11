import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';
import { cn } from '@/lib/utils';

import { AwaitingConfirmationCard } from '../TeacherDashboard.AwaitingConfirmation';
import { NextLessonCard } from './TeacherDashboard.Mobile.Next';
import { attentionReasonText, type AttentionFlag } from '../teacher-attention.helpers';
import {
  formatClock,
  isCancelledStatus,
  nextLessonIndex,
  summariseActiveLessons,
} from '../teacher-format.helpers';

const DEFAULT_MINUTES = 45;
const ROW =
  'flex min-h-11 items-center gap-3 border-t border-[var(--rule-2)] px-4 py-2 first:border-t-0';
const CHEVRON = (
  <span aria-hidden="true" className="text-[var(--ink-4)]">
    ›
  </span>
);

/**
 * Phone composition of the teacher dashboard (design v2 1d): the next lesson,
 * the confirmation bar, the day as a list, then "Wymaga uwagi". Week, studio
 * and library follow underneath, shared with desktop. Rows are at least 44 px.
 */
export const TeacherMobileTop = async ({
  lessons,
  flags,
  now,
  awaitingConfirmation = 0,
}: {
  lessons: DayLesson[];
  flags: AttentionFlag[];
  now: Date;
  awaitingConfirmation?: number;
}) => {
  const [t, locale] = await Promise.all([getTranslations('TeacherHome'), getLocale()]);
  const endOf = (l: DayLesson) =>
    Date.parse(l.scheduledAt) + (l.durationMinutes ?? DEFAULT_MINUTES) * 60_000;
  const nextIdx = nextLessonIndex(lessons, now);
  // A lesson already under way is "next" until it ends, before the first upcoming one.
  const running = lessons.find(
    (l) =>
      !isCancelledStatus(l.status) &&
      Date.parse(l.scheduledAt) <= now.getTime() &&
      endOf(l) > now.getTime()
  );
  const next = nextIdx >= 0 ? lessons[nextIdx] : undefined;
  const hero = running ?? next;
  const stats = summariseActiveLessons(lessons);

  return (
    <div className="mb-3 flex flex-col gap-3">
      {hero && (
        <NextLessonCard
          lesson={hero}
          endIso={new Date(endOf(hero)).toISOString()}
          now={now}
          t={t}
          locale={locale}
        />
      )}
      <AwaitingConfirmationCard count={awaitingConfirmation} />

      <section>
        <div className="mb-2 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]">
          {t('todayCountMobile', { count: stats.count })}
        </div>
        <div className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
          {lessons.length === 0 ? (
            <div className="px-4 py-4 text-[var(--ink-3)]">{t('noLessonsShort')}</div>
          ) : (
            lessons.map((l) => {
              const isCancelled = isCancelledStatus(l.status);
              const isRunning = l.id === running?.id && !isCancelled;
              const isNext = l.id === hero?.id;
              return (
                <Link
                  prefetch={false}
                  key={l.id}
                  href={`/dashboard/lessons/${l.id}`}
                  className={cn(
                    ROW,
                    'text-[var(--ink)] no-underline',
                    isNext && 'bg-[var(--gold-tint)]',
                    isCancelled && 'opacity-55'
                  )}
                >
                  <span
                    className={cn(
                      'w-11 shrink-0 font-[family-name:var(--mono)] text-[12px]',
                      isNext ? 'text-[var(--ink)]' : 'text-[var(--ink-3)]'
                    )}
                  >
                    {formatClock(l.scheduledAt, locale)}
                  </span>
                  <b className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                    {l.studentName ?? l.studentEmail}
                    {isCancelled && (
                      <span className="font-normal text-[var(--ink-3)]"> · {t('cancelled')}</span>
                    )}
                  </b>
                  {isRunning ? (
                    <span className="rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
                      {t('inProgress')}
                    </span>
                  ) : (
                    !isCancelled && CHEVRON
                  )}
                </Link>
              );
            })
          )}
        </div>
      </section>

      {flags.length > 0 && (
        <section>
          <div className="mb-2 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]">
            {t('needsAttentionCount', { count: flags.length })}
          </div>
          <div className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
            {flags.map((f) => (
              <Link
                prefetch={false}
                key={f.key}
                href={f.href}
                className={cn(ROW, 'text-[var(--ink)] no-underline')}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    f.reason.kind === 'inviteAfterFirstLesson'
                      ? 'bg-[var(--gold)]'
                      : 'bg-[var(--danger)]'
                  )}
                />
                <div className="min-w-0 flex-1">
                  <b className="block truncate text-[14px] font-semibold">{f.name ?? f.email}</b>
                  <div className="truncate text-[12px] text-[var(--ink-3)]">
                    {attentionReasonText(t, f.reason)}
                  </div>
                </div>
                {CHEVRON}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
