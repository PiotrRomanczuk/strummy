'use client';

import { useCallback, useMemo, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { saveOnboarding } from '@/app/actions/onboarding';
import type {
  OnboardingRole,
  SkillLevel,
  StudentJourneyData,
  TeacherStudioData,
} from '@/types/onboarding';
import {
  DEFAULT_STUDENT,
  DEFAULT_TEACHER,
  STUDENT_STEPS,
  TEACHER_STEPS,
  type WizardStep,
} from './onboarding.constants';
import { canAdvanceFrom, saveErrorKey, type SaveErrorKey } from './onboarding.helpers';

const toggle = (list: string[], value: string): string[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export interface OnboardingWizard {
  role: OnboardingRole | null;
  step: number;
  steps: WizardStep[];
  student: StudentJourneyData;
  teacher: TeacherStudioData;
  canNext: boolean;
  isSaving: boolean;
  /** Why the last save failed, as a key into `Onboarding.errors.*`; null when it did not. */
  error: SaveErrorKey | null;
  selectRole: (role: OnboardingRole) => void;
  setStudent: <K extends keyof StudentJourneyData>(key: K, value: StudentJourneyData[K]) => void;
  toggleGoal: (goal: string) => void;
  toggleStudentGuitar: (guitar: string) => void;
  setTeacher: <K extends keyof TeacherStudioData>(key: K, value: TeacherStudioData[K]) => void;
  toggleTeaches: (item: string) => void;
  toggleTeacherGuitar: (guitar: string) => void;
  back: () => void;
  next: () => void;
}

export interface UseOnboardingOptions {
  /**
   * Skip the role step: the caller already knows who this is (a student who
   * claimed an invite). The wizard starts on the journey step and the save
   * does not touch the role flags.
   */
  lockedRole?: OnboardingRole;
  /**
   * The level already on the profile (set by the teacher or a Cal.com
   * booking). The journey step starts from it, so leaving it untouched keeps
   * it — the save action writes skill_level only when the answer differs.
   */
  initialSkillLevel?: SkillLevel;
}

/** Owns the onboarding state machine and final persistence. */
export function useOnboarding({
  lockedRole,
  initialSkillLevel,
}: UseOnboardingOptions = {}): OnboardingWizard {
  const t = useTranslations('Onboarding');
  const [role, setRole] = useState<OnboardingRole | null>(lockedRole ?? null);
  const [step, setStep] = useState(0);
  const [student, setStudentState] = useState<StudentJourneyData>(() => ({
    ...DEFAULT_STUDENT,
    skillLevel: initialSkillLevel ?? DEFAULT_STUDENT.skillLevel,
  }));
  const [teacher, setTeacherState] = useState<TeacherStudioData>(() => ({
    ...DEFAULT_TEACHER,
    instrument: t('about.instrumentDefault'),
  }));
  const [error, setError] = useState<SaveErrorKey | null>(null);
  const [isSaving, startSaving] = useTransition();

  const steps = useMemo(() => {
    const all = role === 'teacher' ? TEACHER_STEPS : STUDENT_STEPS;
    return lockedRole ? all.filter((s) => s.key !== 'role') : all;
  }, [role, lockedRole]);
  const currentKey = steps[step]?.key ?? 'role';
  const canNext = canAdvanceFrom(currentKey, role, student, teacher);

  const selectRole = useCallback((next: OnboardingRole) => {
    setRole(next);
    setError(null);
  }, []);

  const setStudent = useCallback<OnboardingWizard['setStudent']>((key, value) => {
    setStudentState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const toggleGoal = useCallback((goal: string) => {
    setStudentState((prev) => ({ ...prev, goals: toggle(prev.goals, goal) }));
  }, []);

  const setTeacher = useCallback<OnboardingWizard['setTeacher']>((key, value) => {
    setTeacherState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const toggleTeaches = useCallback((item: string) => {
    setTeacherState((prev) => ({ ...prev, teaches: toggle(prev.teaches, item) }));
  }, []);

  // "I don't have one yet" is mutually exclusive with owning something: picking
  // it clears the rest, and picking a real instrument clears it. Without that,
  // a stray tap leaves the teacher reading "electric, and no guitar yet".
  const toggleGuitarIn = useCallback((list: string[], guitar: string): string[] => {
    const next = toggle(list, guitar);
    if (!next.includes(guitar)) return next;
    return guitar === 'none' ? ['none'] : next.filter((g) => g !== 'none');
  }, []);

  const toggleStudentGuitar = useCallback(
    (guitar: string) => {
      setStudentState((prev) => ({ ...prev, guitars: toggleGuitarIn(prev.guitars, guitar) }));
    },
    [toggleGuitarIn]
  );

  const toggleTeacherGuitar = useCallback(
    (guitar: string) => {
      setTeacherState((prev) => ({ ...prev, guitars: toggleGuitarIn(prev.guitars, guitar) }));
    },
    [toggleGuitarIn]
  );

  const back = useCallback(() => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  }, []);

  const persist = useCallback(() => {
    if (!role) return;
    startSaving(async () => {
      const res = await saveOnboarding({
        role,
        student: role === 'student' ? student : undefined,
        teacher: role === 'teacher' ? teacher : undefined,
        // No connection. Uncaught, it would unmount the wizard with its answers.
      }).catch(() => ({ error: 'no connection' }));
      if ('error' in res) {
        setError(saveErrorKey(res.error));
        return;
      }
      setStep((s) => Math.min(s + 1, steps.length - 1));
    });
  }, [role, student, teacher, steps.length]);

  const next = useCallback(() => {
    if (!canNext) return;
    setError(null);
    const isBeforeDone = steps[step + 1]?.key === 'done';
    if (isBeforeDone) {
      persist();
      return;
    }
    setStep((s) => Math.min(s + 1, steps.length - 1));
  }, [canNext, persist, step, steps]);

  return {
    role,
    step,
    steps,
    student,
    teacher,
    canNext,
    isSaving,
    error,
    selectRole,
    setStudent,
    toggleGoal,
    toggleStudentGuitar,
    setTeacher,
    toggleTeaches,
    toggleTeacherGuitar,
    back,
    next,
  };
}
