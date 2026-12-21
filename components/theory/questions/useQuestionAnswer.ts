'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { answerTheoryQuestion } from '@/app/dashboard/theory/question-actions';
import { questionErrorKey } from './theory-questions.helpers';
import type { QuestionNotice } from './theory-questions.types';

/** The answer field of one question on the course author's list. */
export function useQuestionAnswer(courseId: string, questionId: string, current: string | null) {
  const t = useTranslations('Theory');
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(current === null);
  const [text, setText] = useState(current ?? '');
  const [notice, setNotice] = useState<QuestionNotice | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    if (!text.trim()) return;
    startTransition(async () => {
      try {
        const result = await answerTheoryQuestion(courseId, questionId, text);
        if ('error' in result) {
          setNotice({ tone: 'error', text: t(questionErrorKey(result.error, 'answer')) });
          return;
        }
        setIsEditing(false);
        setNotice({ tone: 'ok', text: t('courseQuestionsAnswered') });
        router.refresh();
      } catch {
        setNotice({ tone: 'error', text: t('questionsError') });
      }
    });
  }

  function cancel() {
    setText(current ?? '');
    setIsEditing(false);
    setNotice(null);
  }

  return { isEditing, setIsEditing, text, setText, notice, isPending, save, cancel };
}
