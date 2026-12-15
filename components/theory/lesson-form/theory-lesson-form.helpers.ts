import { LESSON_EXCERPT_MAX, LESSON_TITLE_MAX, type LessonValues } from './TheoryLessonForm.Fields';

export interface LessonErrors {
  title?: string;
  excerpt?: string;
}

/** Client-side limits that mirror `TheoryLessonInputSchema`; messages come from `t`. */
export function validateLesson(values: LessonValues, t: (key: string) => string): LessonErrors {
  const errors: LessonErrors = {};
  if (!values.title.trim()) errors.title = t('lessonFormTitleRequiredError');
  else if (values.title.length > LESSON_TITLE_MAX) errors.title = t('lessonFormTitleTooLongError');
  if (values.excerpt.length > LESSON_EXCERPT_MAX) {
    errors.excerpt = t('lessonFormExcerptTooLongError');
  }
  return errors;
}
