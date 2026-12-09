'use client';

import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import type { ChecklistEmpty } from './skills-checklist.helpers';

/**
 * The three ways the lesson list can be empty. `kind` is already resolved in
 * the right order (`resolveChecklistEmpty`), so a student never gets the
 * sentence about the catalog.
 */
export const SkillsChecklistEmpty = ({ kind }: { kind: NonNullable<ChecklistEmpty> }) => {
  const t = useTranslations('Users');

  if (kind === 'student-all') {
    return (
      <EmptyState title={t('skillsEmptyStudentTitle')} description={t('skillsEmptyStudent')} />
    );
  }
  return (
    <EmptyState
      variant="filtered"
      title={kind === 'level-student' ? t('skillsEmptyLevelStudent') : t('skillsEmptyLevel')}
    />
  );
};
