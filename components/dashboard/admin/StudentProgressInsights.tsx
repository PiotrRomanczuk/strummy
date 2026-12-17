'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { TrendingUp } from 'lucide-react';
import { analyzeStudentProgressStream } from '@/app/actions/ai';
import { AIResultFrame } from '@/components/ai/AIResultFrame';
import { AIStreamingStatus } from '@/components/ai/AIStreamingStatus';
import { AIToolCard } from '@/components/ai/AIToolCard';
import { AIStudentSelect, type AIStudent } from '@/components/dashboard/admin/AIStudentSelect';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAIStream } from '@/hooks/useAIStream';
import { logger } from '@/lib/logger';

const TIME_PERIOD_LABEL_KEYS = {
  last_30_days: 'progressPeriodLast30',
  last_90_days: 'progressPeriodLast90',
  all_time: 'progressPeriodAll',
} as const;

type TimePeriod = keyof typeof TIME_PERIOD_LABEL_KEYS;

// Sent to the model as-is: the prompt stays English whatever the UI language.
const TIME_PERIOD_PROMPTS: Record<TimePeriod, string> = {
  last_30_days: 'Last 30 days',
  last_90_days: 'Last 90 days',
  all_time: 'All time',
};

interface StreamParams extends Record<string, unknown> {
  studentId: string;
  timePeriod: string;
}

export function StudentProgressInsights({ students }: { students: AIStudent[] }) {
  const t = useTranslations('AI');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('last_30_days');

  const streamAction = useCallback(async function* (params: StreamParams) {
    yield* await analyzeStudentProgressStream(params);
  }, []);
  const stream = useAIStream(streamAction, {
    onError: (error) => logger.error('Error analyzing student progress:', error),
  });

  const student = students.find((s) => s.id === selectedStudent);
  const hasResult = stream.content !== '' && stream.status !== 'error';

  const analyze = () => {
    if (!student || stream.isStreaming) return;
    void stream.start({ studentId: student.id, timePeriod: TIME_PERIOD_PROMPTS[timePeriod] });
  };

  return (
    <AIToolCard title={t('progressTitle')} description={t('progressDescription')}>
      <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_200px_auto]">
        <AIStudentSelect
          students={students}
          value={selectedStudent}
          onChange={setSelectedStudent}
        />
        <div className="space-y-2">
          <Label>{t('progressPeriodLabel')}</Label>
          <Select value={timePeriod} onValueChange={(v) => setTimePeriod(v as TimePeriod)}>
            <SelectTrigger aria-label={t('progressPeriodLabel')} className="w-full">
              {/* Explicit children: Radix resolves the label only once SelectContent mounted. */}
              <SelectValue>{t(TIME_PERIOD_LABEL_KEYS[timePeriod])}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(TIME_PERIOD_LABEL_KEYS) as TimePeriod[]).map((period) => (
                <SelectItem
                  key={period}
                  value={period}
                  textValue={t(TIME_PERIOD_LABEL_KEYS[period])}
                >
                  {t(TIME_PERIOD_LABEL_KEYS[period])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          onClick={analyze}
          disabled={stream.isStreaming || !student}
          className="w-full md:w-auto"
        >
          <TrendingUp className="size-4" />
          {t('progressAnalyze')}
        </Button>
      </div>

      {!student && (
        <p className="text-center text-[13px] text-[var(--ink-3)]">{t('progressSelectHint')}</p>
      )}

      {student && stream.status !== 'idle' && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-[var(--ink)]">
            {student.full_name || student.email}
          </span>
          <ToneBadge>{t(TIME_PERIOD_LABEL_KEYS[timePeriod])}</ToneBadge>
        </div>
      )}

      <AIStreamingStatus
        status={stream.status}
        tokenCount={stream.tokenCount}
        reasoning={stream.reasoning}
        error={stream.error}
        queueMessage={stream.queueMessage}
        onCancel={stream.cancel}
        onRetry={() => {
          stream.reset();
          analyze();
        }}
      />

      {hasResult && (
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
