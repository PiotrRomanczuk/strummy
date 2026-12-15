'use client';

import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import type { StudentSkill } from '@/app/actions/student-skills';
import type { SkillLevel, SkillStatus } from '@/types/StudentSkills';
import { SkillRow } from './SkillsChecklist.Row';
import {
  assessedSkills,
  isMilestoneLesson,
  lessonProgress,
  type LessonGroup,
} from './skills-checklist.helpers';

const LessonHeader = ({
  lessonNumber,
  isMilestone,
  masteredCount,
  total,
}: {
  lessonNumber: number | null;
  isMilestone: boolean;
  masteredCount: number;
  total: number;
}) => {
  const t = useTranslations('Users');
  return (
    <div className="flex items-baseline gap-2.5">
      <h3 className="m-0 text-[15px] font-semibold text-[var(--ink)]">
        {lessonNumber === null
          ? t('skillsLessonUngrouped')
          : t('skillsLessonLabel', { number: lessonNumber })}
      </h3>
      {isMilestone ? (
        <span className="rounded-[5px] bg-[var(--rule-2)] px-[7px] py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] whitespace-nowrap text-[var(--ink-3)]">
          {t('skillsLessonMilestone')}
        </span>
      ) : null}
      <span className="ml-auto font-mono text-[11px] text-[var(--ink-4)]">
        {t('skillsProgressCount', { done: masteredCount, total })}
      </span>
    </div>
  );
};

/** 4 px bar; the fill width is the one value that is computed at runtime. */
const LessonProgressBar = ({ pct, label }: { pct: number; label: string }) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(pct)}
    className="mt-1 mb-2 h-1 overflow-hidden rounded-full bg-[var(--rule)]"
  >
    <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${pct}%` }} />
  </div>
);

type Props = {
  lesson: LessonGroup;
  level: SkillLevel;
  studentSkills: StudentSkill[];
  canEdit: boolean;
  isUpdating: boolean;
  onUpdate: (skillId: string, status: SkillStatus) => void;
  onSaveNote?: (skillId: string, notes: string) => void;
  /** Student view: render only assessed rows. */
  assessedOnly?: boolean;
};

export const SkillsChecklistLesson = ({
  lesson,
  level,
  studentSkills,
  canEdit,
  isUpdating,
  onUpdate,
  onSaveNote,
  assessedOnly = false,
}: Props) => {
  const t = useTranslations('Users');
  const { lessonNumber, skills } = lesson;
  const isMilestone = isMilestoneLesson(level, lessonNumber);
  // Progress is deliberately measured against the WHOLE lesson, not the visible
  // subset: "2/3 mastered" over two rendered rows is what tells a student there
  // is a third skill still to come, without listing something nobody has
  // assessed yet. Filtering the denominator too would always read "2/2" and
  // quietly claim the lesson was finished.
  const { masteredCount, total, pct } = lessonProgress(skills, studentSkills);
  const visibleSkills = assessedOnly ? assessedSkills(skills, studentSkills) : skills;

  return (
    <section className="mb-5">
      <LessonHeader
        lessonNumber={lessonNumber}
        isMilestone={isMilestone}
        masteredCount={masteredCount}
        total={total}
      />
      <LessonProgressBar
        pct={pct}
        label={t('skillsProgressCount', { done: masteredCount, total })}
      />
      <Card className="gap-0 divide-y divide-[var(--rule)] overflow-hidden py-0">
        {visibleSkills.map((skill) => (
          <SkillRow
            key={skill.id}
            row={{ skill, studentSkill: studentSkills.find((ss) => ss.skill_id === skill.id) }}
            canEdit={canEdit}
            isUpdating={isUpdating}
            onUpdate={onUpdate}
            onSaveNote={onSaveNote}
          />
        ))}
      </Card>
    </section>
  );
};
