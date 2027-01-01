'use client';

import { useState, useCallback } from 'react';
import { useLocale } from 'next-intl';
import { generateEmailDraftStream } from '@/app/actions/ai';
import type { AIStudent } from '@/components/dashboard/admin/AIStudentSelect';
import { useAIStream } from '@/hooks/useAIStream';
import { parseEmailDraft, type EmailDraft } from '@/lib/ai/parse-email-draft';
import { logger } from '@/lib/logger';
import { emailDetails, missingEmailField } from './email-draft.helpers';
import {
  EMPTY_EMAIL_FIELDS,
  type EmailFieldValues,
  type EmailType,
} from '../EmailDraftGenerator.Fields';

/** The form, the stream and the editable draft of the e-mail generator. */
export function useEmailDraft(students: AIStudent[]) {
  const locale = useLocale();
  const [selectedStudent, setSelectedStudent] = useState('');
  const [templateType, setTemplateType] = useState<EmailType>('lesson_reminder');
  const [fields, setFields] = useState<EmailFieldValues>(EMPTY_EMAIL_FIELDS);
  const [draft, setDraft] = useState<EmailDraft | null>(null);

  const streamAction = useCallback(async function* (params: Record<string, unknown>) {
    yield* await generateEmailDraftStream(params as Parameters<typeof generateEmailDraftStream>[0]);
  }, []);

  const aiStream = useAIStream(streamAction, {
    onChunk: (fullContent) => setDraft(parseEmailDraft(fullContent)),
    onError: (error) => logger.error('[EmailDraftGenerator] Streaming error:', error),
  });

  const student = students.find((s) => s.id === selectedStudent);
  const missing = missingEmailField(templateType, fields);

  const generate = async () => {
    if (!student || missing || aiStream.isStreaming) return;
    setDraft(null);
    await aiStream.start({
      template_type: templateType,
      student_name: student.full_name || student.email,
      studentId: student.id,
      details: emailDetails(templateType, fields, locale),
    });
  };

  return {
    selectedStudent,
    setSelectedStudent,
    templateType,
    setTemplateType,
    fields,
    changeFields: (patch: Partial<EmailFieldValues>) =>
      setFields((prev) => ({ ...prev, ...patch })),
    draft,
    setDraft,
    student,
    missing,
    generate,
    aiStream,
  };
}
