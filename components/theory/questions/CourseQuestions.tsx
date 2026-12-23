'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { CourseQuestionsItem } from './CourseQuestions.Item';
import { countUnanswered } from './theory-questions.helpers';
import type { CourseQuestion } from './theory-questions.types';

interface CourseQuestionsProps {
  courseId: string;
  /** Every question under the chapters of this course, newest first. */
  questions: CourseQuestion[];
}

/**
 * "Students' questions" on the course page, for the course author: every
 * question with its chapter, a "without an answer" filter, the answer in place.
 */
export function CourseQuestions({ courseId, questions }: CourseQuestionsProps) {
  const t = useTranslations('Theory');
  const waiting = countUnanswered(questions);
  const [isOnlyWaiting, setIsOnlyWaiting] = useState(waiting > 0);
  const shown = isOnlyWaiting ? questions.filter((q) => q.answer === null) : questions;
  const filterId = `questions-filter-${courseId}`;

  return (
    <Card id="questions" className="scroll-mt-24 gap-4">
      <CardHeader>
        <CardTitle className="font-serif text-lg font-normal">
          {t('courseQuestionsTitle')}
        </CardTitle>
        <CardDescription>
          {questions.length === 0
            ? t('courseQuestionsEmpty')
            : t('courseQuestionsUnanswered', { count: waiting })}
        </CardDescription>
      </CardHeader>
      {questions.length > 0 && (
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2">
            <Switch id={filterId} checked={isOnlyWaiting} onCheckedChange={setIsOnlyWaiting} />
            <Label htmlFor={filterId}>{t('courseQuestionsFilter')}</Label>
          </div>
          {shown.length > 0 ? (
            <ul>
              {shown.map((question) => (
                <CourseQuestionsItem key={question.id} courseId={courseId} question={question} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t('courseQuestionsAllAnswered')}</p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
