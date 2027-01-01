'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { createLogger } from '@/lib/logger';
import type { SkillStatus } from '@/types/StudentSkills';
import { UpsertStudentSkillInputSchema } from '@/schemas/StudentSkillSchema';

export type { SkillStatus, SkillLevel, Skill, StudentSkill } from '@/types/StudentSkills';

const log = createLogger('student-skills');

/**
 * Empty means "remove the note", decided once here so the UI can send a
 * textarea's raw value without special-casing whitespace.
 */
const normalizeNote = (notes: string | undefined): string | null => {
  const trimmed = notes?.trim();
  return trimmed ? trimmed : null;
};

export async function upsertStudentSkill(
  studentId: string,
  skillId: string,
  status: SkillStatus,
  notes?: string
) {
  const parsed = UpsertStudentSkillInputSchema.safeParse({
    student_id: studentId,
    skill_id: skillId,
    status,
    notes,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input' };
  }

  const { user, isTeacher, isAdmin, isDevelopment } = await getUserWithRolesSSR();

  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  if (!user || (!isTeacher && !isAdmin)) {
    return { error: 'Unauthorized. Only teachers and admins can update skills.' };
  }

  const supabase = await createClient();

  // Check if it already exists
  const { data: existing } = await supabase
    .from('student_skills')
    .select('id')
    .eq('student_id', studentId)
    .eq('skill_id', skillId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('student_skills')
      .update({
        status,
        // `notes` is OMITTED when the caller didn't supply it, not nulled.
        // This wrote `notes ?? null` until 2026-08-15, so every status change
        // from the dropdown — which passes no notes — erased whatever the
        // teacher had written. Harmless while nothing wrote notes; the bug
        // that would have broken SKL-3 on first use.
        ...(notes !== undefined ? { notes: normalizeNote(notes) } : {}),
        last_assessed_at: new Date().toISOString(),
      })
      .eq('id', existing.id);

    if (error) {
      log.error('Error updating student skill', { code: error.code, existingId: existing.id });
      return { error: 'Could not save the skill' };
    }
  } else {
    const { error } = await supabase.from('student_skills').insert({
      student_id: studentId,
      skill_id: skillId,
      status,
      notes: normalizeNote(notes),
      last_assessed_at: new Date().toISOString(),
    });

    if (error) {
      log.error('Error inserting student skill', { code: error.code, skillId });
      return { error: 'Could not save the skill' };
    }
  }

  // Was `/dashboard/users/students/${studentId}/skills`, a route that
  // doesn't exist — the real student detail page is `/dashboard/users/[id]`,
  // so the Skills tab never got revalidated after a write.
  revalidatePath(`/dashboard/users/${studentId}`);
  return { success: true };
}
