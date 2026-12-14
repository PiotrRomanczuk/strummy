import Link from 'next/link';
import { Target, Timer, TrendingUp, Zap } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { ChordQuizStats } from '@/lib/services/chord-quiz-stats-queries';
import { DAILY_XP_GOAL, levelFor } from '@/lib/services/chord-quiz-progress.helpers';
import { QUIZ_SESSION_LENGTH } from '@/schemas/ChordQuizAttemptSchema';
import { cn } from '@/lib/utils';

import { QuizModeCard, QuizStatTile, QuizStreakBadge } from './QuizHome.Parts';
import { QuizHomeGoal, QuizHomeWeakest } from './QuizHome.Sections';
import { formatSeconds, formatXp, goalShare } from './quiz-home.helpers';
import { QUIZ_EYEBROW, QUIZ_SERIF } from './quiz-home.styles';

type Props = { stats: ChordQuizStats; dueCount: number };

const QUIZ_HREF = '/dashboard/skills/chord-quiz';
const REVIEW_HREF = `${QUIZ_HREF}?mode=review`;

/** Quiz home (design v2, 2a/2b): header, four tiles, daily goal, modes, weakest chords. */
export async function QuizHome({ stats, dueCount }: Props) {
  const t = await getTranslations('Skills');
  const { level, toNext } = levelFor(stats.totalXp);
  const hasDue = dueCount > 0;
  const isFirstTime = stats.weakest.length === 0;

  return (
    <div className="ui-quiz-home">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className={QUIZ_EYEBROW}>{t('hubTitle')}</p>
          <h1
            className={cn(QUIZ_SERIF, 'mt-1 text-[26px] font-semibold tracking-tight md:text-3xl')}
          >
            {t('quizTitle')}
          </h1>
        </div>
        <div className="flex flex-col items-end gap-2 md:flex-row md:items-center md:gap-3">
          <QuizStreakBadge label={t('streakLabel', { count: stats.streak })} />
          <Link
            href="/dashboard/skills/history"
            className="text-xs whitespace-nowrap text-[var(--ink-3)] hover:text-[var(--ink)]"
          >
            {t('historyLink')}
          </Link>
        </div>
      </header>

      <div className="ui-quiz-stats">
        <QuizStatTile
          isAccent
          icon={<Zap size={14} />}
          label={t('statXp')}
          value={formatXp(stats.totalXp)}
          sub={t('statXpSub', { count: formatXp(toNext), level: level + 1 })}
        />
        <QuizStatTile
          icon={<Target size={14} />}
          label={t('statToday')}
          value={`${stats.xpToday}/${DAILY_XP_GOAL}`}
          sub={t('statTodaySub')}
          progress={goalShare(stats.xpToday, DAILY_XP_GOAL)}
        />
        <QuizStatTile
          icon={<TrendingUp size={14} />}
          label={t('statAccuracy')}
          value={stats.accuracy7d == null ? '—' : `${stats.accuracy7d}%`}
          sub={t('statAccuracySub')}
        />
        <QuizStatTile
          className="ui-quiz-stat-extra"
          icon={<Timer size={14} />}
          label={t('statAvg')}
          value={formatSeconds(stats.avgResponseMs)}
          sub={t('statAvgSub')}
        />
      </div>

      <QuizHomeGoal xpToday={stats.xpToday} sessionsToday={stats.sessionsToday} />

      <section>
        <h2 className="ui-quiz-h2">{t('pickMode')}</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {hasDue && (
            <QuizModeCard
              isPrimary
              href={REVIEW_HREF}
              title={t('modeReviewTitle')}
              desc={t('modeReviewDesc')}
              time={t('hubDueCount', { count: dueCount })}
              start={t('modeStart')}
            />
          )}
          <QuizModeCard
            isPrimary={!hasDue}
            href={QUIZ_HREF}
            title={t('modeNameTitle')}
            desc={t('modeNameDesc')}
            time={t('modeNameTime', { count: QUIZ_SESSION_LENGTH })}
            start={isFirstTime ? t('modeFirstRound') : t('modeStart')}
          />
        </div>
      </section>

      <QuizHomeWeakest weakest={stats.weakest} />
    </div>
  );
}
