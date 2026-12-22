'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { askTheoryQuestion } from '@/app/dashboard/theory/question-actions';
import { questionErrorKey } from './theory-questions.helpers';
import type { QuestionNotice } from './theory-questions.types';

/** The student's question form: send, then a visible result and a fresh thread. */
export function useChapterQuestion(courseId: string, lessonId: string) {
  const t = useTranslations('Theory');
  const router = useRouter();
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<QuestionNotice | null>(null);
  const [isPending, startTransition] = useTransition();

  function send() {
    if (!text.trim()) return;
    startTransition(async () => {
      try {
        const result = await askTheoryQuestion(courseId, lessonId, text);
        if ('error' in result) {
          setNotice({ tone: 'error', text: t(questionErrorKey(result.error, 'question')) });
          return;
        }
        setText('');
        setNotice({ tone: 'ok', text: t('questionsSent') });
        router.refresh();
      } catch {
        setNotice({ tone: 'error', text: t('questionsError') });
      }
    });
  }

  return { text, setText, notice, isPending, send };
}
