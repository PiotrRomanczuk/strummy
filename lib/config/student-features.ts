/**
 * Features a teacher turns on per student, so a beginner is not overwhelmed.
 * A new student-facing feature gets a key here and starts hidden for everyone.
 * Staff always see it. Stored in `student_feature_access`.
 */

import { isModuleEnabled, type ModuleId } from './modules';

export const STUDENT_FEATURES = ['song-harmony', 'chord-map'] as const;

export type StudentFeature = (typeof STUDENT_FEATURES)[number];

/** The module a feature belongs to: with that module switched off there is nothing to turn on. */
export const STUDENT_FEATURE_MODULE = {
  'song-harmony': 'songs',
  'chord-map': 'skills',
} as const satisfies Record<StudentFeature, ModuleId>;

export const availableStudentFeatures = (): StudentFeature[] =>
  STUDENT_FEATURES.filter((feature) => isModuleEnabled(STUDENT_FEATURE_MODULE[feature]));

export const isStudentFeature = (value: string): value is StudentFeature =>
  (STUDENT_FEATURES as readonly string[]).includes(value);
