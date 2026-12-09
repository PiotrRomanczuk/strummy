'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { lessonErrorRefs } from './lesson-form-errors.helpers';

/** Returns a function turning a server error string into text in the user's language. */
export function useLessonErrorText(): (message: string) => string {
  const tLessons = useTranslations('Lessons');
  const tValidation = useTranslations('Validation');

  return useCallback(
    (message: string) => {
      const texts = lessonErrorRefs(message).map((ref) => {
        if (ref.namespace === 'Lessons') return tLessons(ref.key);
        return tValidation.has(ref.key) ? tValidation(ref.key) : tLessons('errorSaveFailed');
      });
      const sentences = texts.map((text) => (/[.!?]$/.test(text) ? text : `${text}.`));
      return Array.from(new Set(sentences)).join(' ');
    },
    [tLessons, tValidation]
  );
}
