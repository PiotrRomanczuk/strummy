import { getTranslations } from 'next-intl/server';

import { ChordDiagram } from '@/components/skills/chord-quiz/ChordDiagram';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import type { ChordAccuracy } from '@/lib/services/chord-quiz-stats-queries';
import { DAILY_XP_GOAL } from '@/lib/services/chord-quiz-progress.helpers';
import { cn } from '@/lib/utils';

import { QuizBar } from './QuizHome.Parts';
import { accuracyTone, goalShare } from './quiz-home.helpers';
import { QUIZ_CARD, QUIZ_EYEBROW, QUIZ_SERIF, TONE_CLASS } from './quiz-home.styles';

type GoalProps = { xpToday: number; sessionsToday: number };

/** "Cel dnia": XP still missing to keep the streak, or the done message. */
export async function QuizHomeGoal({ xpToday, sessionsToday }: GoalProps) {
  const t = await getTranslations('Skills');
  const share = goalShare(xpToday, DAILY_XP_GOAL);
  const xpLeft = Math.max(0, DAILY_XP_GOAL - xpToday);
  const percent = Math.round(share * 100);

  return (
    <section className={cn(QUIZ_CARD, 'p-5 md:p-6')}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className={QUIZ_EYEBROW}>{t('goalEyebrow')}</p>
          {xpLeft > 0 ? (
            <p className={cn(QUIZ_SERIF, 'mt-0.5 text-lg font-semibold')}>
              {t('goalLeft', { count: xpLeft })}
            </p>
          ) : (
            <p
              role="status"
              className="mt-1 rounded-lg border border-[var(--success)]/40 bg-[var(--success)]/10 px-3 py-2 text-[13px] font-medium text-[var(--success)]"
            >
              {t('goalDone')}
            </p>
          )}
        </div>
        <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
          {percent}%
        </span>
      </div>
      <QuizBar share={share} label={t('goalEyebrow')} className="h-2.5" />
      <p className="mt-3 text-xs text-[var(--ink-4)]">{t('goalFoot', { count: sessionsToday })}</p>
    </section>
  );
}

/** "Ćwiczysz": up to six weakest chords with diagram and accuracy, or the empty hint. */
export async function QuizHomeWeakest({ weakest }: { weakest: ChordAccuracy[] }) {
  const t = await getTranslations('Skills');
  const items = weakest
    .slice(0, 6)
    .map((w) => ({ ...w, voicing: CHORD_VOICINGS.find((v) => v.id === w.chordId) }))
    .filter((w) => w.voicing);

  return (
    <section>
      <h2 className="ui-quiz-h2">{t('workingOn')}</h2>
      {items.length === 0 ? (
        <p className={cn(QUIZ_SERIF, 'text-[13px] text-[var(--ink-4)] italic')}>
          {t('workingOnEmpty')}
        </p>
      ) : (
        <div className="ui-quiz-chords">
          {items.map((w) => (
            <div key={w.chordId} className={cn(QUIZ_CARD, 'p-3')}>
              <div className="mb-2 grid place-items-center">
                {w.voicing && <ChordDiagram voicing={w.voicing} size="sm" hideName />}
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className={cn(QUIZ_SERIF, 'text-sm font-semibold')}>{w.voicing?.name}</span>
                <span
                  className={cn(
                    'font-[family-name:var(--mono)] text-[11px] font-medium tabular-nums',
                    TONE_CLASS[accuracyTone(w.pct)]
                  )}
                >
                  {w.pct}%
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
