'use client';

import { useTranslations } from 'next-intl';

import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import { Button } from '@/components/ui/button';
import { SKILL_LEVELS, type SkillLevel } from '@/types/StudentSkills';
import { countMastered } from './skills-checklist.helpers';

const levelLabelKey = (level: SkillLevel): string =>
  `skillLevel${level[0].toUpperCase()}${level.slice(1)}`;

/**
 * Level selector, with a mastered/total tally per tab.
 *
 * The tally counts against the FULL catalog for that level even in the
 * student's filtered view — it is the honest denominator, and the one the
 * lesson progress bars below already use.
 */
export const LevelTabs = ({
  skillsByLevel,
  studentSkills,
  activeLevel,
  onSelect,
}: {
  skillsByLevel: Map<SkillLevel, Skill[]>;
  studentSkills: StudentSkill[];
  activeLevel: SkillLevel;
  onSelect: (level: SkillLevel) => void;
}) => {
  const t = useTranslations('Users');
  return (
    <div className="ui-tabs" role="tablist" aria-label={t('detailTabSkills')}>
      {SKILL_LEVELS.map((level) => {
        const skills = skillsByLevel.get(level) ?? [];
        return (
          <Button
            key={level}
            type="button"
            variant="ghost"
            role="tab"
            aria-selected={activeLevel === level}
            className={`ui-tab h-auto rounded-none${activeLevel === level ? ' is-active' : ''}`}
            onClick={() => onSelect(level)}
          >
            {t(levelLabelKey(level))} —{' '}
            {t('skillsProgressCount', {
              done: countMastered(skills, studentSkills),
              total: skills.length,
            })}
          </Button>
        );
      })}
    </div>
  );
};

export const ErrorNote = ({ message }: { message: string | null }) => {
  if (!message) return null;
  return (
    <div role="alert" className="px-4 pb-4 font-mono text-[11px] text-[var(--danger)] sm:px-6">
      {message}
    </div>
  );
};
