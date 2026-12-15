'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import { TabCard } from '@/components/users/student-detail/StudentDetail.Section';
import { SkillsChecklistEmpty } from './SkillsChecklist.Empty';
import { SkillsChecklistHeader } from './SkillsChecklist.Header';
import { SkillsChecklistLevel } from './SkillsChecklist.Level';
import { ErrorNote, LevelTabs } from './SkillsChecklist.Tabs';
import {
  firstAssessedLevel,
  groupSkillsByLevel,
  resolveChecklistEmpty,
} from './skills-checklist.helpers';
import { useSkillAssessment } from './useSkillAssessment';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import type { SkillLevel } from '@/types/StudentSkills';

type Props = {
  studentId: string;
  studentSkills: StudentSkill[];
  availableSkills: Skill[];
  canEdit: boolean;
  /** Whose voice the header speaks in. Only the three header strings differ. */
  variant?: 'teacher' | 'student';
  /**
   * Show only skills the teacher has assessed. On for the student's own view:
   * the catalog is ~79 entries, and opening on a wall of "not started" reads as
   * "you have learned nothing" — the opposite of what this screen is for.
   * Lesson progress still counts against the FULL lesson, so "2/3 mastered"
   * stays true and shows there is more to come without listing it.
   */
  assessedOnly?: boolean;
};

export const SkillsChecklist = ({
  studentId,
  studentSkills,
  availableSkills,
  canEdit,
  variant = 'teacher',
  assessedOnly = false,
}: Props) => {
  const t = useTranslations('Users');
  const suffix = variant === 'student' ? 'Student' : '';
  const { isUpdating, error, updateStatus, saveNote } = useSkillAssessment(
    studentId,
    studentSkills
  );
  const [activeLevel, setActiveLevel] = useState<SkillLevel>(() =>
    assessedOnly ? firstAssessedLevel(availableSkills, studentSkills) : 'beginner'
  );

  const skillsByLevel = useMemo(() => groupSkillsByLevel(availableSkills), [availableSkills]);
  const activeSkills = skillsByLevel.get(activeLevel) ?? [];
  const empty = resolveChecklistEmpty(assessedOnly, studentSkills, activeSkills);
  const isStudentView = variant === 'student';

  const masteredCount = studentSkills.filter((ss) => ss.status === 'mastered').length;
  const content = (
    <>
      <SkillsChecklistHeader
        isStudentView={isStudentView}
        eyebrow={t(`detailSkillsEyebrow${suffix}`)}
        title={t(`detailSkillsTitle${suffix}`)}
        intro={t(`detailSkillsIntro${suffix}`)}
      >
        {/* Nothing assessed yet: the tabs would all read 0/N and every panel
            would be empty, so the empty state replaces them. */}
        {empty !== 'student-all' && (
          <LevelTabs
            skillsByLevel={skillsByLevel}
            studentSkills={studentSkills}
            activeLevel={activeLevel}
            onSelect={setActiveLevel}
          />
        )}
      </SkillsChecklistHeader>

      {empty ? (
        <SkillsChecklistEmpty kind={empty} />
      ) : (
        <div className={isStudentView ? undefined : 'px-4 pb-4 sm:px-6'}>
          <SkillsChecklistLevel
            skills={activeSkills}
            studentSkills={studentSkills}
            canEdit={canEdit}
            isUpdating={isUpdating}
            onUpdate={updateStatus}
            onSaveNote={saveNote}
            level={activeLevel}
            assessedOnly={assessedOnly}
          />
        </div>
      )}

      <ErrorNote message={error} />
    </>
  );

  if (isStudentView) {
    return <Card className="gap-0 border-0 bg-transparent py-0">{content}</Card>;
  }
  return (
    <TabCard
      title={t('detailTabSkills')}
      subtitle={t('detailSkillsMasteredCount', {
        mastered: masteredCount,
        total: availableSkills.length,
      })}
    >
      {content}
    </TabCard>
  );
};
