'use client';

import { useTranslations } from 'next-intl';

import { OnboardingNavBar } from './Onboarding.NavBar';
import { OnboardingPending } from './OnboardingPending';
import { OnboardingRail } from './Onboarding.Rail';
import { OnboardingSteps } from './Onboarding.Steps';
import { wizardProgress } from './onboarding.helpers';
import { useOnboarding } from './useOnboarding';
import type { OnboardingRole, SkillLevel } from '@/types/onboarding';

type Props = { firstName?: string; lockedRole?: OnboardingRole; initialSkillLevel?: SkillLevel };

/**
 * Onboarding wizard shell (design v2, "Onboarding" 1a–1f): a two-pane card
 * (step rail + content) from `lg` up; below it the rail folds into a header
 * with the progress and the action bar sticks to the bottom of the screen.
 * Both paths run through it: the teacher branch adds studio setup with a live
 * preview, the student branch captures level, goals and a daily practice
 * target. Persistence and the step machinery live in useOnboarding.
 */
export const Onboarding = ({ firstName, lockedRole, initialSkillLevel }: Props) => {
  const t = useTranslations('Onboarding');
  const wizard = useOnboarding({ lockedRole, initialSkillLevel });
  const { steps, step, role } = wizard;
  const stepKey = steps[step]?.key ?? 'role';
  const isDone = stepKey === 'done';
  const nextLabel = steps[step + 1]?.key === 'done' ? t('nav.finish') : t('nav.continue');
  const progress = wizardProgress(
    steps.map((s) => s.key),
    step,
    lockedRole
  );
  // The blocked reason and the "change it later" note live in the action bar,
  // next to the button they explain.
  const hint =
    stepKey === 'journey' ? t(wizard.canNext ? 'nav.laterHint' : 'journey.pickGoal') : undefined;

  // A teacher request leaves the account awaiting an admin: the same screen
  // the account sees on every later visit (design 2d), not a second variant.
  if (isDone && role === 'teacher') return <OnboardingPending />;

  return (
    <div className="grid min-h-dvh bg-[var(--ivory)] text-[var(--ink)] lg:place-items-center lg:p-6">
      <div className="grid min-h-dvh w-full grid-cols-1 grid-rows-[auto_1fr] bg-[var(--card)] lg:min-h-[640px] lg:max-w-[1120px] lg:grid-cols-[300px_minmax(0,1fr)] lg:overflow-hidden lg:rounded-2xl lg:border lg:border-[var(--rule)] lg:shadow-[var(--shadow-md)]">
        <OnboardingRail progress={progress} role={role} />

        <div className="flex min-w-0 flex-col px-[18px] pt-5 lg:px-11 lg:pt-[34px]">
          <OnboardingSteps
            wizard={wizard}
            stepKey={stepKey}
            firstName={firstName}
            progress={progress}
          />

          {!isDone && (
            <OnboardingNavBar
              onBack={step > 0 ? wizard.back : undefined}
              onNext={wizard.next}
              nextLabel={nextLabel}
              canNext={wizard.canNext}
              isSaving={wizard.isSaving}
              error={wizard.error}
              hint={hint}
            />
          )}
        </div>
      </div>
    </div>
  );
};
