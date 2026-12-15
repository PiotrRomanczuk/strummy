'use client';

import { useTranslations } from 'next-intl';

import type { SkillLevel, StudentJourneyData } from '@/types/onboarding';
import { OnbHeader, OnbQuestion } from '../onboarding.shared';
import { Chip, LevelCard, SegmentTile } from '../Onboarding.Controls';
import {
  GOAL_OPTIONS,
  GUITAR_OPTIONS,
  LEVEL_OPTIONS,
  PRACTICE_TARGETS,
} from '../onboarding.constants';

type Props = {
  eyebrow: string;
  student: StudentJourneyData;
  onSetLevel: (level: SkillLevel) => void;
  onToggleGoal: (goal: string) => void;
  onToggleGuitar: (guitar: string) => void;
  onSetTarget: (minutes: number) => void;
};

export const StepJourney = ({
  eyebrow,
  student,
  onSetLevel,
  onToggleGoal,
  onToggleGuitar,
  onSetTarget,
}: Props) => {
  const t = useTranslations('Onboarding');
  return (
    <div>
      <OnbHeader eyebrow={eyebrow} title={t('journey.title')} sub={t('journey.sub')} />

      <div>
        <OnbQuestion label={t('journey.levelLabel')} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5 lg:grid-cols-2 xl:grid-cols-4">
          {LEVEL_OPTIONS.map((option) => (
            <LevelCard
              key={option.key}
              title={t(`levels.${option.key}.title`)}
              sub={t(`levels.${option.key}.sub`)}
              active={student.skillLevel === option.key}
              onClick={() => onSetLevel(option.key)}
            />
          ))}
        </div>

        <OnbQuestion label={t('journey.goalsLabel')} hint={t('journey.goalsHint')} />
        <div className="flex flex-wrap gap-2">
          {GOAL_OPTIONS.map((goal) => (
            <Chip
              key={goal.key}
              label={t(`goals.${goal.key}`)}
              active={student.goals.includes(goal.key)}
              onClick={() => onToggleGoal(goal.key)}
            />
          ))}
        </div>

        <OnbQuestion label={t('journey.guitarsLabel')} hint={t('journey.guitarsHint')} />
        <div data-testid="student-guitars" className="flex flex-wrap gap-2">
          {GUITAR_OPTIONS.map((guitar) => (
            <Chip
              key={guitar.key}
              label={t(`guitars.${guitar.key}`)}
              active={student.guitars.includes(guitar.key)}
              onClick={() => onToggleGuitar(guitar.key)}
            />
          ))}
        </div>

        <OnbQuestion label={t('journey.targetLabel')} />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PRACTICE_TARGETS.map((minutes) => (
            <SegmentTile
              key={minutes}
              value={minutes}
              unit={t('journey.targetUnit')}
              active={student.dailyGoalMinutes === minutes}
              onClick={() => onSetTarget(minutes)}
            />
          ))}
        </div>
      </div>

      {student.goals.length > 0 && (
        <div
          data-testid="journey-summary"
          className="mt-4 rounded-[9px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3.5 py-[11px] text-[13px] leading-normal text-[var(--ink-2)]"
        >
          <span className="font-[family-name:var(--serif)] italic text-gold-ink">
            {t('journey.summaryLead')}
          </span>{' '}
          — {t('journey.summaryBody')}
        </div>
      )}
    </div>
  );
};
