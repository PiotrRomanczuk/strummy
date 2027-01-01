import type { ChapterQuestion, CourseQuestion } from './theory-questions.types';

interface QuestionRow {
  id: string;
  lesson_id: string;
  body: string;
  answer: string | null;
  answered_at: string | null;
  created_at: string;
  student?: { full_name: string | null } | null;
}

export function toChapterQuestion(row: QuestionRow): ChapterQuestion {
  return {
    id: row.id,
    body: row.body,
    answer: row.answer,
    answeredAt: row.answered_at,
    createdAt: row.created_at,
  };
}

/** Rows of a course joined with chapter titles; a question under a removed chapter is dropped. */
export function toCourseQuestions(
  rows: QuestionRow[],
  lessons: { id: string; title: string }[]
): CourseQuestion[] {
  const titles = new Map(lessons.map((l) => [l.id, l.title]));
  return rows.flatMap((row) => {
    const lessonTitle = titles.get(row.lesson_id);
    if (lessonTitle === undefined) return [];
    return [
      {
        ...toChapterQuestion(row),
        lessonId: row.lesson_id,
        lessonTitle,
        studentName: row.student?.full_name?.trim() || null,
      },
    ];
  });
}

export function countUnanswered(questions: ChapterQuestion[]): number {
  return questions.filter((q) => q.answer === null).length;
}

/**
 * Message key (namespace `Theory`) for the fixed error texts of
 * `app/dashboard/theory/question-actions.ts`.
 */
export function questionErrorKey(error: string, kind: 'question' | 'answer'): string {
  if (error === 'Too many questions waiting for an answer') return 'questionsErrorLimit';
  if (error === 'Invalid text') {
    return kind === 'question' ? 'questionsErrorInvalid' : 'courseQuestionsAnswerInvalid';
  }
  if (error === 'Not allowed' || error === 'Not authenticated') return 'questionsErrorNotAllowed';
  return 'questionsError';
}
