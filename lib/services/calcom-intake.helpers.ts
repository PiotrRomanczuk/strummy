import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import type { CalcomAttendee, CalcomBookingPayload } from './calcom';
import { intakeNoteText, resolveChildProfile, resolveParentProfile } from './calcom-family';
import { findProfileByEmail, normalizeEmail } from './profile-email-lookup';

const log = createLogger('calcom');

/**
 * Maps the "Gitara-lekcja" event type's four skill-level answers onto
 * profiles.skill_level. Order matches components/onboarding/onboarding.constants.ts:
 * 'novice' means "a few months in", not "starting from zero" — that's 'beginner'.
 */
const SKILL_LEVEL_BY_ANSWER: Record<string, string> = {
  'Zaczynam od zera': 'beginner',
  Podstawowy: 'novice',
  Średniozaawansowany: 'intermediate',
  Zaawansowany: 'advanced',
};

export interface IntakeAnswers {
  isForChild: boolean;
  /** "Imię dziecka" (`child_name`) when the booking form asks for it; null otherwise. */
  childName: string | null;
  age: number | null;
  hasOwnInstrument: boolean | null;
  skillLevel: string | null;
}

export function extractIntakeAnswers(responses: CalcomBookingPayload['responses']): IntakeAnswers {
  const value = (identifier: string) => responses?.[identifier]?.value;

  const ageRaw = value('student_age');
  const age = typeof ageRaw === 'number' ? ageRaw : Number(ageRaw) || null;

  const instrumentAnswer = value('has_own_instrument');
  const hasOwnInstrument =
    instrumentAnswer === 'Tak' ? true : instrumentAnswer === 'Nie' ? false : null;

  const skillAnswer = value('guitar_skill_level');
  const skillLevel =
    typeof skillAnswer === 'string' ? (SKILL_LEVEL_BY_ANSWER[skillAnswer] ?? null) : null;

  const childNameAnswer = value('child_name');
  const childName =
    typeof childNameAnswer === 'string' && childNameAnswer.trim()
      ? childNameAnswer.trim().slice(0, 120)
      : null;

  return {
    isForChild: value('student_or_child') === 'Swoje dziecko',
    childName,
    age,
    hasOwnInstrument,
    skillLevel,
  };
}

/**
 * The student a booking is for, or null when the address belongs to a profile
 * that is not a student (a parent's, a teacher's). As everywhere else, such a
 * match is refused: neither booked onto nor given a second profile.
 */
export async function resolveStudentId(
  admin: ReturnType<typeof createAdminClient>,
  attendee: CalcomAttendee,
  email: string,
  intake: IntakeAnswers
): Promise<string | null> {
  if (intake.isForChild) {
    const parentId = await resolveParentProfile(admin, email, attendee.name, attendee.phoneNumber);
    return resolveChildProfile(admin, parentId, attendee.name, intake);
  }

  const existingProfile = await findProfileByEmail(admin, email);

  // Booking-form answers are unverified guesses about a real, already-known
  // person — never overwrite their existing profile with them.
  if (existingProfile?.is_student) return existingProfile.id;
  if (existingProfile) {
    log.warn('Cal.com booking left for the teacher: the attendee is not a student', {
      profileId: existingProfile.id,
    });
    return null;
  }

  const { data: created, error: createError } = await admin
    .from('profiles')
    .insert({
      full_name: attendee.name,
      invite_email: normalizeEmail(email),
      is_shadow: true,
      // The booking page is in Polish; the column default is English.
      locale: 'pl',
      is_student: true,
      student_status: 'active',
      skill_level: intake.skillLevel,
      has_own_instrument: intake.hasOwnInstrument,
      notes: intakeNoteText(intake.age),
    })
    .select('id')
    .single();

  if (createError || !created) {
    log.error('Error creating shadow student for Cal.com booking:', createError);
    throw new Error('Cal.com webhook: could not create student profile');
  }
  return created.id;
}
