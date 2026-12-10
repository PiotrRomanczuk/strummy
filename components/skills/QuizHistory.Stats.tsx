import type { ReactNode } from 'react';
import { Flame, Hash, Trophy, Zap } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';

import type { ChordQuizHistory } from '@/lib/services/chord-quiz-history-queries';
import { levelFor } from '@/lib/services/chord-quiz-progress.helpers';
import { cn } from '@/lib/utils';

type TileProps = { icon: ReactNode; label: string; value: string; sub: string; isAccent?: boolean };

function Tile({ icon, label, value, sub, isAccent = false }: TileProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border p-4',
        isAccent ? 'bg-gradient-to-br from-[var(--gold-tint)] to-card to-70%' : 'bg-card'
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <span
          className={cn(
            'grid size-7 place-items-center rounded-lg',
            isAccent
              ? 'bg-[color-mix(in_oklab,var(--gold)_18%,transparent)] text-[var(--gold-2)]'
              : 'bg-[var(--rule-2)] text-[var(--ink-3)]'
          )}
        >
          {icon}
        </span>
        <span className="font-mono text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]">
          {label}
        </span>
      </div>
      <div className="font-serif text-[26px] font-semibold leading-none">{value}</div>
      <div className="mt-2 text-xs text-[var(--ink-4)]">{sub}</div>
    </div>
  );
}

/** Four stat tiles: quizzes, best streak, total XP, mastered chords (2x2 on a phone). */
export async function QuizHistoryStats({ history }: { history: ChordQuizHistory }) {
  const t = await getTranslations('Skills');
  const nf = new Intl.NumberFormat(await getLocale());
  const sessionsSub =
    history.accuracy30d == null
      ? t('historySessionsSub')
      : t('historySessionsAccuracySub', { pct: nf.format(history.accuracy30d) });

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        icon={<Hash size={14} />}
        label={t('historySessions')}
        value={nf.format(history.sessions30d)}
        sub={sessionsSub}
      />
      <Tile
        icon={<Flame size={14} />}
        label={t('historyBestStreak')}
        value={nf.format(history.bestStreak)}
        sub={t('historyBestStreakSub', { count: history.streak })}
      />
      <Tile
        isAccent
        icon={<Zap size={14} />}
        label={t('historyTotalXp')}
        value={nf.format(history.totalXp)}
        sub={t('historyTotalXpSub', { level: levelFor(history.totalXp).level })}
      />
      <Tile
        icon={<Trophy size={14} />}
        label={t('historyMastered')}
        value={`${nf.format(history.mastered)}/${nf.format(history.chordsSeen)}`}
        sub={t('historyMasteredSub')}
      />
    </div>
  );
}
