'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { QuestionNoticeLine } from './QuestionNoticeLine';
import { useChapterQuestion } from './useChapterQuestion';
import type { ChapterQuestion } from './theory-questions.types';

interface ChapterQuestionsProps {
  courseId: string;
  lessonId: string;
  /** The student's own questions under this chapter, oldest first. */
  questions: ChapterQuestion[];
}

/**
 * "A question about this chapter" under the chapter, for the student: their
 * questions with the teacher's answers, and a field to ask the next one. Only
 * the student and the course author see the thread.
 */
export function ChapterQuestions({ courseId, lessonId, questions }: ChapterQuestionsProps) {
  const t = useTranslations('Theory');
  const q = useChapterQuestion(courseId, lessonId);
  const fieldId = `question-${lessonId}`;

  return (
    <section
      id="questions"
      aria-labelledby={`${fieldId}-title`}
      className="mt-6 scroll-mt-24 space-y-4 rounded-xl border border-border bg-card p-4 md:p-5"
    >
      <div className="space-y-1">
        <h2 id={`${fieldId}-title`} className="font-serif text-lg">
          {t('questionsTitle')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('questionsHint')}</p>
      </div>

      {questions.length > 0 && (
        <ul className="space-y-3">
          {questions.map((question) => (
            <QuestionThread key={question.id} question={question} />
          ))}
        </ul>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={fieldId} variant="field">
          {t('questionsLabel')}
        </Label>
        <Textarea
          id={fieldId}
          value={q.text}
          maxLength={2000}
          placeholder={t('questionsPlaceholder')}
          onChange={(event) => q.setText(event.target.value)}
        />
        <Button
          disabled={!q.text.trim()}
          loading={q.isPending}
          onClick={q.send}
          className="max-md:min-h-12 max-md:w-full"
        >
          {t('questionsSend')}
        </Button>
      </div>

      <QuestionNoticeLine notice={q.notice} />
    </section>
  );
}

function QuestionThread({ question }: { question: ChapterQuestion }) {
  const t = useTranslations('Theory');
  const format = useFormatter();

  return (
    <li className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-xs text-muted-foreground">
        {format.dateTime(new Date(question.createdAt), { dateStyle: 'medium' })}
      </p>
      <p className="whitespace-pre-wrap text-sm">{question.body}</p>
      {question.answer === null ? (
        <ToneBadge tone="neutral">{t('questionsWaiting')}</ToneBadge>
      ) : (
        <div className="space-y-1 border-l-2 border-primary pl-3">
          <p className="text-xs font-medium text-muted-foreground">{t('questionsAnswerHeading')}</p>
          <p className="whitespace-pre-wrap text-sm">{question.answer}</p>
        </div>
      )}
    </li>
  );
}
