'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Mail } from 'lucide-react';
import { generateEmailDraftStream } from '@/app/actions/ai';
import { AIResultFrame } from '@/components/ai/AIResultFrame';
import { AIStreamingStatus } from '@/components/ai/AIStreamingStatus';
import { AIToolCard } from '@/components/ai/AIToolCard';
import { AIStudentSelect, type AIStudent } from '@/components/dashboard/admin/AIStudentSelect';
import {
  EMPTY_EMAIL_FIELDS,
  EmailDraftFields,
  type EmailFieldValues,
  type EmailType,
} from '@/components/dashboard/admin/EmailDraftGenerator.Fields';
import { AIAssistButton } from '@/components/lessons/shared/AIAssistButton';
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

const EMAIL_TYPE_LABEL_KEYS = {
  lesson_reminder: 'emailTypeLessonReminder',
  progress_report: 'emailTypeProgressReport',
  payment_reminder: 'emailTypePaymentReminder',
  milestone_celebration: 'emailTypeMilestoneCelebration',
} as const;

export function EmailDraftGenerator({ students }: { students: AIStudent[] }) {
  const t = useTranslations('AI');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [templateType, setTemplateType] = useState<EmailType>('lesson_reminder');
  const [fields, setFields] = useState<EmailFieldValues>(EMPTY_EMAIL_FIELDS);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const streamAction = useCallback(async function* (params: Record<string, unknown>) {
    yield* await generateEmailDraftStream(params as Parameters<typeof generateEmailDraftStream>[0]);
  }, []);

  const aiStream = useAIStream(streamAction, {
    onChunk: (fullContent) => {
      try {
        if (fullContent.includes('"subject"') && fullContent.includes('"body"')) {
          const parsed = JSON.parse(fullContent);
          setSubject(String(parsed.subject || ''));
          setBody(String(parsed.body || ''));
        } else {
          setBody(fullContent);
        }
      } catch {
        setBody(fullContent);
      }
    },
    onError: (error) => logger.error('[EmailDraftGenerator] Streaming error:', error),
  });

  const student = students.find((s) => s.id === selectedStudent);

  const handleGenerate = async () => {
    if (!student || aiStream.isStreaming) return;
    setSubject('');
    setBody('');

    // Sent to the model as-is: defaults stay English (data sent to AI is a backend task).
    const detailsByTemplate = {
      lesson_reminder: {
        lesson_date: fields.lessonDate,
        lesson_time: fields.lessonTime,
        practice_songs: fields.practiceSongs,
        notes: 'Looking forward to your lesson!',
      },
      progress_report: { practice_songs: fields.practiceSongs },
      payment_reminder: {
        amount: fields.amount || '$100',
        due_date: new Date().toLocaleDateString('en-US'),
      },
      milestone_celebration: { achievement: fields.achievement || 'Completed first song' },
    };

    await aiStream.start({
      template_type: templateType,
      student_name: student.full_name || student.email,
      studentId: student.id,
      details: detailsByTemplate[templateType],
    });
  };

  const openInMail = () => {
    if (!student?.email) return;
    const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(`mailto:${student.email}?${query}`);
  };

  return (
    <AIToolCard title={t('emailTitle')} description={t('emailDescription')}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <AIStudentSelect
          students={students}
          value={selectedStudent}
          onChange={setSelectedStudent}
        />
        <div className="space-y-2">
          <Label>{t('emailTypeLabel')}</Label>
          <Select value={templateType} onValueChange={(v) => setTemplateType(v as EmailType)}>
            <SelectTrigger aria-label={t('emailTypeLabel')} className="w-full">
              {/* Explicit children: Radix resolves the label only once SelectContent mounted. */}
              <SelectValue>{t(EMAIL_TYPE_LABEL_KEYS[templateType])}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(EMAIL_TYPE_LABEL_KEYS) as EmailType[]).map((type) => (
                <SelectItem key={type} value={type}>
                  {t(EMAIL_TYPE_LABEL_KEYS[type])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <EmailDraftFields
        type={templateType}
        values={fields}
        onChange={(patch) => setFields((prev) => ({ ...prev, ...patch }))}
      />

      <AIAssistButton
        onClick={handleGenerate}
        disabled={!student}
        label={t('emailGenerate')}
        status={aiStream.status}
        tokenCount={aiStream.tokenCount}
        onCancel={aiStream.cancel}
        className="w-full justify-center max-sm:min-h-11 sm:w-auto"
      />

      <AIStreamingStatus
        status={aiStream.status}
        tokenCount={aiStream.tokenCount}
        reasoning={aiStream.reasoning}
        error={aiStream.error}
        onCancel={aiStream.cancel}
        onRetry={() => {
          aiStream.reset();
          void handleGenerate();
        }}
      />

      {body && (
        <AIResultFrame
          text={body}
          copyText={`${t('emailSubject')} ${subject}\n\n${body}`}
          actions={
            student?.email ? (
              <Button
                variant="outline"
                size="sm"
                onClick={openInMail}
                disabled={aiStream.isStreaming}
              >
                <Mail className="size-4" />
                {t('emailOpenInMail')}
              </Button>
            ) : null
          }
        >
          {subject && (
            <p className="mb-2 font-medium">
              <span className="text-[var(--ink-3)]">{t('emailSubject')}</span> {subject}
            </p>
          )}
          <div className="whitespace-pre-wrap">{body}</div>
        </AIResultFrame>
      )}
    </AIToolCard>
  );
}
