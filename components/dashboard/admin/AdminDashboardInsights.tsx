'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { BarChart3 } from 'lucide-react';
import { generateAdminInsightsStream } from '@/app/actions/ai';
import { AIResultFrame } from '@/components/ai/AIResultFrame';
import { AIStreamingStatus } from '@/components/ai/AIStreamingStatus';
import { AIToolCard } from '@/components/ai/AIToolCard';
import { Button } from '@/components/ui/button';
import { useAIStream } from '@/hooks/useAIStream';
import { logger } from '@/lib/logger';

interface AdminStats {
  totalUsers: number;
  totalTeachers: number;
  totalStudents: number;
  totalSongs: number;
  totalLessons: number;
  recentUsers: Array<{
    id: string;
    full_name: string | null;
    email: string | null;
    created_at: string;
  }>;
}

interface Props {
  adminStats: AdminStats;
}

export function AdminDashboardInsights({ adminStats }: Props) {
  const t = useTranslations('AI');
  const format = useFormatter();
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const streamAction = useCallback(async function* (params: Record<string, unknown>) {
    yield* await generateAdminInsightsStream(
      params as Parameters<typeof generateAdminInsightsStream>[0]
    );
  }, []);
  const stream = useAIStream(streamAction, {
    onComplete: () => setLastUpdated(new Date()),
    onError: (error) => logger.error('Error generating admin insights:', error),
  });

  const tiles = useMemo(
    () => [
      { key: 'insightsStudents', value: adminStats.totalStudents },
      { key: 'insightsLessons', value: adminStats.totalLessons },
      { key: 'insightsSongs', value: adminStats.totalSongs },
      { key: 'insightsTeachers', value: adminStats.totalTeachers },
    ],
    [adminStats]
  );

  const generate = () => {
    if (stream.isStreaming) return;
    const monthAgo = new Date();
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    const newStudentsThisMonth = adminStats.recentUsers.filter(
      (user) => new Date(user.created_at) > monthAgo
    ).length;

    void stream.start({
      totalUsers: adminStats.totalUsers,
      totalStudents: adminStats.totalStudents,
      totalTeachers: adminStats.totalTeachers,
      totalLessons: adminStats.totalLessons,
      recentUsers: newStudentsThisMonth,
      timeframe: 'last_30_days',
    });
  };

  return (
    <AIToolCard
      title={t('insightsTitle')}
      description={t('insightsDescription')}
      aside={
        lastUpdated && (
          <span className="hidden shrink-0 font-mono text-[12px] text-[var(--ink-4)] sm:block">
            {t('insightsUpdated', {
              time: format.dateTime(lastUpdated, { hour: '2-digit', minute: '2-digit' }),
            })}
          </span>
        )
      }
    >
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {tiles.map((tile) => (
          <div
            key={tile.key}
            className="rounded-xl border border-[var(--rule)] bg-[var(--card)] px-4 py-3"
          >
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
              {t(tile.key)}
            </div>
            <div className="mt-1.5 font-serif text-[26px] leading-none text-[var(--ink)]">
              {tile.value}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <Button onClick={generate} disabled={stream.isStreaming} className="w-full sm:w-auto">
          <BarChart3 className="size-4" />
          {t('insightsGenerate')}
        </Button>
        {stream.status === 'idle' && (
          <p className="text-[13px] text-[var(--ink-4)]">{t('insightsHint')}</p>
        )}
      </div>

      <AIStreamingStatus
        status={stream.status}
        tokenCount={stream.tokenCount}
        reasoning={stream.reasoning}
        error={stream.error}
        queueMessage={stream.queueMessage}
        onCancel={stream.cancel}
        onRetry={() => {
          stream.reset();
          generate();
        }}
      />

      {stream.content !== '' && stream.status !== 'error' && (
        <AIResultFrame
          text={stream.content}
          actions={
            <Link
              href="/dashboard/ai/history"
              className="text-[13px] text-[var(--gold-2)] underline-offset-2 hover:underline"
            >
              {t('resultHistoryLink')}
            </Link>
          }
        />
      )}
    </AIToolCard>
  );
}
