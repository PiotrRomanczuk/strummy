'use client';

import { useTranslations } from 'next-intl';
import { AIStreamingStatus } from '@/components/ai/AIStreamingStatus';
import { AIToolCard } from '@/components/ai/AIToolCard';
import { AIStudentSelect, type AIStudent } from '@/components/dashboard/admin/AIStudentSelect';
import {
  EmailDraftFields,
  type EmailType,
} from '@/components/dashboard/admin/EmailDraftGenerator.Fields';
import { EmailDraftResult } from '@/components/dashboard/admin/email-draft/EmailDraftGenerator.Result';
import { useEmailDraft } from '@/components/dashboard/admin/email-draft/useEmailDraft';
import { AIAssistButton } from '@/components/lessons/shared/AIAssistButton';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const EMAIL_TYPE_LABEL_KEYS = {
  lesson_reminder: 'emailTypeLessonReminder',
  progress_report: 'emailTypeProgressReport',
  payment_reminder: 'emailTypePaymentReminder',
  milestone_celebration: 'emailTypeMilestoneCelebration',
} as const;

export function EmailDraftGenerator({ students }: { students: AIStudent[] }) {
  const t = useTranslations('AI');
  const {
    selectedStudent,
    setSelectedStudent,
    templateType,
    setTemplateType,
    fields,
    changeFields,
    draft,
    setDraft,
    student,
    missing,
    generate,
    aiStream,
  } = useEmailDraft(students);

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

      <EmailDraftFields type={templateType} values={fields} onChange={changeFields} />
      {missing && <p className="text-sm text-[var(--ink-3)]">{t(missing)}</p>}

      <AIAssistButton
        onClick={generate}
        disabled={!student || Boolean(missing)}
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
          void generate();
        }}
      />

      {draft && (
        <EmailDraftResult
          draft={draft}
          onChange={setDraft}
          email={student?.email || undefined}
          isStreaming={aiStream.isStreaming}
        />
      )}
    </AIToolCard>
  );
}
