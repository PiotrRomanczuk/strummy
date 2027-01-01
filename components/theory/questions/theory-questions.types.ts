/** One question as the screens show it. */
export interface ChapterQuestion {
  id: string;
  body: string;
  answer: string | null;
  answeredAt: string | null;
  createdAt: string;
}

/** A question on the course author's list: with who asked and under which chapter. */
export interface CourseQuestion extends ChapterQuestion {
  lessonId: string;
  lessonTitle: string;
  /** Null when the profile is not readable; the list then shows a generic name. */
  studentName: string | null;
}

export type QuestionNotice = { tone: 'ok' | 'error'; text: string };
