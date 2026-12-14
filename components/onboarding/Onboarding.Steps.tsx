'use client';

import { useTranslations } from 'next-intl';

import type { WizardProgress } from './onboarding.helpers';
import type { OnboardingWizard } from './useOnboarding';
import { StepAbout } from './steps/StepAbout';
import { StepDone } from './steps/StepDone';
import { StepJourney } from './steps/StepJourney';
import { StepRole } from './steps/StepRole';
import { StepSchedule } from './steps/StepSchedule';
import { StepStudio } from './steps/StepStudio';

type Props = {
  wizard: OnboardingWizard;
  stepKey: string;
  firstName?: string;
  /** Position the rail shows; counts a finished password step for an invited student. */
  progress: WizardProgress;
};

/** Maps the active step key to its step component. */
export const OnboardingSteps = ({ wizard, stepKey, firstName, progress }: Props) => {
  // Each step used to hardcode its own "Step 2 of 5" eyebrow. The teacher path
  // has six steps, and the left rail counts them from the same array the wizard
  // walks — so the two disagreed on screen for the whole flow ("STEP 2 OF 5"
  // beside "Step 2 of 6"). Deriving it here means the count cannot drift again
  // when a step is added or removed.
  const t = useTranslations('Onboarding');
  const eyebrow = t('stepEyebrow', { current: progress.current + 1, total: progress.total });

  switch (stepKey) {
    case 'role':
      return <StepRole role={wizard.role} onSelect={wizard.selectRole} />;
    case 'journey':
      return (
        <StepJourney
          eyebrow={eyebrow}
          student={wizard.student}
          onSetLevel={(level) => wizard.setStudent('skillLevel', level)}
          onToggleGoal={wizard.toggleGoal}
          onToggleGuitar={wizard.toggleStudentGuitar}
          onSetTarget={(minutes) => wizard.setStudent('dailyGoalMinutes', minutes)}
        />
      );
    case 'about':
      return (
        <StepAbout
          eyebrow={eyebrow}
          teacher={wizard.teacher}
          onChange={wizard.setTeacher}
          onToggleGuitar={wizard.toggleTeacherGuitar}
        />
      );
    case 'studio':
      return (
        <StepStudio
          eyebrow={eyebrow}
          teacher={wizard.teacher}
          onChange={wizard.setTeacher}
          onToggleTeaches={wizard.toggleTeaches}
        />
      );
    case 'schedule':
      return <StepSchedule eyebrow={eyebrow} />;
    case 'done':
      return <StepDone role={wizard.role} firstName={firstName} />;
    default:
      return null;
  }
};
