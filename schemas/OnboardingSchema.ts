import { z } from 'zod';

/**
 * Schema for onboarding form validation.
 * Validates user preferences and learning goals during first-time setup.
 */
export const OnboardingSchema = z.object({
  role: z.enum(['student', 'teacher']).optional().default('student'),
  goals: z.array(z.string()).min(1, 'Please select at least one goal'),
  skillLevel: z.enum(['beginner', 'novice', 'intermediate', 'advanced'], {
    message: 'Please select your skill level',
  }),
  learningStyle: z.array(z.string()).optional().default([]),
  instrumentPreference: z.array(z.string()).optional().default([]),
});

const shortText = z.string().max(200);
const textList = z.array(z.string().max(100)).max(50);

/**
 * Payload of the `saveOnboarding` server action (`types/onboarding.ts`),
 * checked before the action touches the database. Free text is length-capped,
 * numbers are bounded; `role` is the only required field.
 */
export const OnboardingSavePayloadSchema = z.object({
  role: z.enum(['student', 'teacher']),
  student: z
    .object({
      skillLevel: z.enum(['beginner', 'novice', 'intermediate', 'advanced']),
      goals: textList,
      dailyGoalMinutes: z.number().int().min(1).max(600),
      guitars: textList,
    })
    .optional(),
  teacher: z
    .object({
      displayName: shortText,
      instrument: shortText,
      yearsExperience: z.string().max(3),
      studioName: shortText,
      tagline: z.string().max(500),
      city: shortText,
      timezone: z.string().max(100),
      teaches: textList,
      defaultLessonMinutes: z.number().int().min(5).max(480),
      guitars: textList,
    })
    .optional(),
});

/** Type inferred from OnboardingSchema for form data */
export type OnboardingFormData = z.infer<typeof OnboardingSchema>;
