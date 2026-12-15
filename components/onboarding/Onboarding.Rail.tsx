/**
 * Left rail of the onboarding wizard (design v2 1a/1e): brand mark, headline,
 * step tracker and a "time left" footer from `lg` up; a header with the
 * progress segments below it. Presentational: the step list and the position
 * come from `wizardProgress`.
 */
import { useTranslations } from 'next-intl';

import { PickMark } from '@/components/shared/BrandMark';
import { cn } from '@/lib/utils';
import type { OnboardingRole } from '@/types/onboarding';
import { estimateMinutesLeft, type WizardProgress } from './onboarding.helpers';

const roleLabelKey = (role: OnboardingRole | null) =>
  role === 'teacher' ? 'railRoleTeacher' : role === 'student' ? 'railRoleStudent' : 'railRoleNone';

/**
 * The last step reads differently per path, so `done` has three message keys.
 * Until a role is picked the rail stays neutral (design 2a): the questions
 * after the role step depend on it, so they are one "a few questions" step.
 */
const stepMessageKey = (key: string, role: OnboardingRole | null): string => {
  if (role === null) return key === 'role' ? key : key === 'done' ? 'doneNeutral' : 'questions';
  return key === 'done' ? (role === 'teacher' ? 'doneTeacher' : 'doneStudent') : key;
};

const railSubKey = (role: OnboardingRole | null) =>
  role === 'teacher' ? 'railSubTeacher' : role === 'student' ? 'railSubStudent' : 'railSubNone';

const BrandLogo = () => (
  <span className="flex items-center gap-2.5">
    <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-[var(--gold)] to-[var(--gold-2)] shadow-[inset_0_-1px_0_rgba(0,0,0,0.15)]">
      <PickMark size={18} stroke="var(--on-accent)" />
    </span>
    <span className="font-[family-name:var(--serif)] text-[19px] font-medium">Strummy</span>
  </span>
);

const StepDot = ({ done, active, index }: { done: boolean; active: boolean; index: number }) => (
  <span
    aria-hidden="true"
    className={cn(
      'z-[1] grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] font-[family-name:var(--mono)] text-[11px] font-semibold',
      done && 'border-[var(--gold)] bg-[var(--gold)] text-[var(--on-accent)]',
      active && 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]',
      !done && !active && 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-4)]'
    )}
  >
    {done ? '✓' : index + 1}
  </span>
);

const StepList = ({
  progress,
  role,
}: {
  progress: WizardProgress;
  role: OnboardingRole | null;
}) => {
  const t = useTranslations('Onboarding');
  return (
    <ol className="m-0 flex-1 list-none p-0">
      {progress.keys.map((key, i) => {
        const done = i < progress.current;
        const active = i === progress.current;
        const messageKey = stepMessageKey(key, role);
        return (
          <li
            key={key}
            aria-current={active ? 'step' : undefined}
            className="relative flex gap-3.5 py-2.5"
          >
            {i < progress.keys.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute bottom-[-10px] left-[11px] top-[34px] w-0.5',
                  done ? 'bg-[var(--gold)]' : 'bg-[var(--rule)]'
                )}
              />
            )}
            <StepDot done={done} active={active} index={i} />
            <span className="pt-0.5">
              <span
                className={cn(
                  'block text-[13.5px]',
                  active || done ? 'text-[var(--ink)]' : 'text-[var(--ink-4)]',
                  active ? 'font-medium' : 'font-normal'
                )}
              >
                {t(`steps.${messageKey}.title`)}
              </span>
              {t.has(`steps.${messageKey}.sub`) && (
                <span className="mt-0.5 block text-[11px] text-[var(--ink-4)]">
                  {t(`steps.${messageKey}.sub`)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

/** Phone header: logo, "Krok n z m" and one segment per step. */
const CompactHeader = ({ progress }: { progress: WizardProgress }) => {
  const t = useTranslations('Onboarding');
  return (
    <div className="lg:hidden" data-testid="onboarding-compact-rail">
      <div className="flex items-center justify-between">
        <BrandLogo />
        <span className="font-[family-name:var(--mono)] text-[12px] text-[var(--ink-4)]">
          {t('stepEyebrow', { current: progress.current + 1, total: progress.total })}
        </span>
      </div>
      <div aria-hidden="true" className="mt-3 flex gap-1.5">
        {progress.keys.map((key, i) => (
          <span
            key={key}
            className={cn(
              'h-0.5 flex-1 rounded-full',
              i < progress.current && 'bg-[var(--ink)]',
              i === progress.current && 'bg-[var(--gold)]',
              i > progress.current && 'bg-[var(--rule)]'
            )}
          />
        ))}
      </div>
    </div>
  );
};

export const OnboardingRail = ({
  progress,
  role,
}: {
  progress: WizardProgress;
  role: OnboardingRole | null;
}) => {
  const t = useTranslations('Onboarding');
  const isLast = progress.current === progress.total - 1;
  return (
    <aside className="flex flex-col border-b border-[var(--rule)] bg-[var(--paper)] px-[18px] py-3.5 lg:border-b-0 lg:border-r lg:px-[26px] lg:py-7">
      <CompactHeader progress={progress} />

      <div className="hidden flex-1 flex-col lg:flex">
        <BrandLogo />
        <div className="mt-2 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
          {t(roleLabelKey(role))}
        </div>
        <h2 className="mb-1.5 mt-[22px] font-[family-name:var(--serif)] text-[26px] font-normal leading-[1.15] tracking-[-0.02em]">
          {t.rich('railTitle', {
            em: (chunks) => <em className="italic text-[var(--gold-2)]">{chunks}</em>,
          })}
        </h2>
        <p className="m-0 text-[13px] leading-normal text-[var(--ink-3)]">{t(railSubKey(role))}</p>
        <div className="mt-[26px] flex flex-1 flex-col">
          <StepList progress={progress} role={role} />
        </div>
        {!isLast && (
          <p className="m-0 mt-4 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
            {t('railProgress', {
              current: progress.current + 1,
              total: progress.total,
              minutes: estimateMinutesLeft(progress.total, progress.current),
            })}
          </p>
        )}
      </div>
    </aside>
  );
};
