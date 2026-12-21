'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { QuestionNoticeLine } from './QuestionNoticeLine';
import { useQuestionAnswer } from './useQuestionAnswer';
import type { CourseQuestion } from './theory-questions.types';

interface CourseQuestionsItemProps {
  courseId: string;
  question: CourseQuestion;
}

/** One question on the course author's list: who, which chapter, the text, the answer in place. */
export function CourseQuestionsItem({ courseId, question }: CourseQuestionsItemProps) {
  const t = useTranslations('Theory');
  const format = useFormatter();
  const a = useQuestionAnswer(courseId, question.id, question.answer);
  const student = question.studentName ?? t('courseQuestionsUnknownStudent');

  return (
    <li className="space-y-2 border-b border-border py-3 last:border-b-0">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{student}</span>
        {' · '}
        <Link
          href={`/dashboard/theory/${courseId}/${question.lessonId}`}
          className="underline-offset-2 hover:underline"
        >
          {question.lessonTitle}
        </Link>
        {' · '}
        {format.dateTime(new Date(question.createdAt), { dateStyle: 'medium' })}
      </p>
      <p className="whitespace-pre-wrap text-sm">{question.body}</p>

      <QuestionAnswer question={question} answer={a} />

      <QuestionNoticeLine notice={a.notice} />
    </li>
  );
}

type AnswerState = ReturnType<typeof useQuestionAnswer>;

/** The saved answer with "correct it", or the field to write one. */
function QuestionAnswer({
  question,
  answer: a,
}: {
  question: CourseQuestion;
  answer: AnswerState;
}) {
  const t = useTranslations('Theory');
  const fieldId = `answer-${question.id}`;

  if (!a.isEditing) {
    return (
      <div className="space-y-1 border-l-2 border-primary pl-3">
        <p className="whitespace-pre-wrap text-sm">{question.answer}</p>
        <Button size="sm" variant="ghost" onClick={() => a.setIsEditing(true)}>
          {t('courseQuestionsAnswerEdit')}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={fieldId} variant="field">
        {t('courseQuestionsAnswerLabel')}
      </Label>
      <Textarea
        id={fieldId}
        value={a.text}
        maxLength={4000}
        onChange={(event) => a.setText(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!a.text.trim()} loading={a.isPending} onClick={a.save}>
          {question.answer === null
            ? t('courseQuestionsAnswerAction')
            : t('courseQuestionsAnswerSave')}
        </Button>
        {question.answer !== null && (
          <Button size="sm" variant="ghost" onClick={a.cancel}>
            {t('courseQuestionsCancel')}
          </Button>
        )}
      </div>
    </div>
  );
}
