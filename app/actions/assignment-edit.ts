'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { authorizeAssignmentAction } from '@/lib/services/assignment-action-auth';
import type { AssignmentActionError } from '@/lib/services/assignment-action-errors';
import {
  AssignmentInputSchema,
  ChecklistSchema,
  keepStoredTicks,
  type ChecklistItem,
  type SubmissionType,
} from '@/schemas/AssignmentSchema';
import { getVoicingById } from '@/lib/music-theory/chord-voicings';
import {
  CREATED_ASSIGNMENT_SELECT,
  notifyAssignmentCreated,
  type CreatedAssignment,
} from '@/lib/services/assignment-created-notifier';
import { createLogger } from '@/lib/logger';
import { canActOnStudent } from '@/lib/access/teacher-student-check';

const log = createLogger('assignment-edit-actions');

export type AssignmentFormValues = {
  studentId: string;
  teacherId?: string;
  title: string;
  description?: string;
  dueDate?: string;
  songId?: string | null;
  /** The lesson the homework belongs to. null = none; undefined = untouched on update. */
  lessonId?: string | null;
  /** On update a step that is already stored keeps its stored tick (see `checklistToSave`). */
  checklist?: ChecklistItem[];
  /** Chord IDs to drill. undefined = untouched, [] = clear the drill (ASG-4). */
  chordDrillChordIds?: string[];
  /** Daily practice target in minutes. null = no target; undefined = untouched. */
  dailyTargetMinutes?: number | null;
  /** Expected proof mode; undefined = untouched (defaults to self_report in DB). */
  submissionType?: SubmissionType;
};

type AssignmentActionResult = { assignmentId: string } | { error: AssignmentActionError };

const STAFF = { write: true, roles: ['admin', 'teacher'] } as const;

const toIso = (value?: string): string | undefined => {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

/**
 * Normalize a submitted drill: dedupe, drop unknown chord IDs. Returns the drill
 * config, or null when there's nothing to drill; `undefined` input (field never
 * set) passes through so an update leaves an existing drill untouched.
 */
const toChordDrill = (ids?: string[]): { chord_ids: string[] } | null | undefined => {
  if (ids === undefined) return undefined;
  const valid = Array.from(new Set(ids)).filter((id) => getVoicingById(id));
  return valid.length > 0 ? { chord_ids: valid } : null;
};

/** Create an assignment (teacher/admin only) and notify the student in-app. */
export async function createAssignmentAction(
  values: AssignmentFormValues
): Promise<AssignmentActionResult> {
  const auth = await authorizeAssignmentAction(STAFF);
  if ('error' in auth) return auth;
  const { profileId, isAdmin } = auth.caller;

  // lessons.teacher_id / assignments.teacher_id are profiles.id, and the
  // insert policies check the row against current_profile_id(). `user.id`
  // is an auth id, so writing it here fails RLS outright.
  const teacherId = isAdmin && values.teacherId ? values.teacherId : profileId;
  if (!isAdmin && values.teacherId && values.teacherId !== profileId) {
    return { error: 'forbidden' };
  }

  const parsed = AssignmentInputSchema.safeParse({
    title: values.title,
    description: values.description || undefined,
    due_date: toIso(values.dueDate),
    teacher_id: teacherId,
    student_id: values.studentId,
    song_id: values.songId || null,
    lesson_id: values.lessonId || null,
    checklist: values.checklist,
    chord_drill: toChordDrill(values.chordDrillChordIds),
    daily_target_minutes: values.dailyTargetMinutes ?? null,
    submission_type: values.submissionType ?? 'self_report',
  });
  if (!parsed.success) return { error: 'invalid' };

  const supabase = await createClient();
  // The insert policy refuses another teacher's student too; this check turns
  // that into its own code instead of a row-level-security error.
  if (!(await canActOnStudent(supabase, { profileId, isAdmin }, parsed.data.student_id))) {
    return { error: 'not_your_student' };
  }
  const { data, error } = await supabase
    .from('assignments')
    .insert(parsed.data)
    .select(CREATED_ASSIGNMENT_SELECT)
    .single();
  if (error || !data) {
    log.error('Failed to insert assignment', { code: error?.code });
    return { error: 'failed' };
  }

  const created = data as unknown as CreatedAssignment;
  await notifyAssignmentCreated(created);

  revalidatePath('/dashboard/assignments');
  return { assignmentId: created.id };
}

/**
 * The checklist an edit stores: the submitted steps with the ticks the database
 * holds now. The form cannot tick a step, it only carries the ticks it loaded,
 * so writing it as sent undid whatever the student ticked in the meantime.
 */
async function checklistToSave(
  supabase: Awaited<ReturnType<typeof createClient>>,
  assignmentId: string,
  submitted: ChecklistItem[]
): Promise<{ items: ChecklistItem[] } | { error: AssignmentActionError }> {
  const edited = ChecklistSchema.safeParse(submitted);
  if (!edited.success) return { error: 'invalid' };

  const { data, error } = await supabase
    .from('assignments')
    .select('checklist')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    log.error('Failed to read the stored checklist', { code: error.code });
    return { error: 'failed' };
  }
  if (!data) return { error: 'not_found' };
  const stored = ChecklistSchema.safeParse(data.checklist).data ?? [];
  return { items: keepStoredTicks(edited.data, stored) };
}

/** Update an assignment's editable fields (teacher/admin only). */
export async function updateAssignmentAction(
  assignmentId: string,
  values: AssignmentFormValues
): Promise<AssignmentActionResult> {
  const auth = await authorizeAssignmentAction(STAFF);
  if ('error' in auth) return auth;

  const updatePayload: Record<string, unknown> = {
    title: values.title,
    description: values.description || null,
    due_date: toIso(values.dueDate) ?? null,
    song_id: values.songId || null,
    updated_at: new Date().toISOString(),
  };
  if (values.chordDrillChordIds !== undefined) {
    updatePayload.chord_drill = toChordDrill(values.chordDrillChordIds);
  }
  if (values.dailyTargetMinutes !== undefined) {
    updatePayload.daily_target_minutes = values.dailyTargetMinutes;
  }
  if (values.submissionType !== undefined) {
    updatePayload.submission_type = values.submissionType;
  }
  // The edit form has no lesson field, so an absent id must not unlink the homework.
  if (values.lessonId !== undefined) updatePayload.lesson_id = values.lessonId || null;

  const supabase = await createClient();
  if (values.checklist !== undefined) {
    const checklist = await checklistToSave(supabase, assignmentId, values.checklist);
    if ('error' in checklist) return checklist;
    updatePayload.checklist = checklist.items;
  }
  const { data, error } = await supabase
    .from('assignments')
    .update(updatePayload)
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .select('id')
    .single();
  if (error || !data) {
    if (error?.code === 'PGRST116') return { error: 'not_found' };
    log.error('Failed to update assignment', { code: error?.code });
    return { error: 'failed' };
  }

  revalidatePath('/dashboard/assignments');
  revalidatePath(`/dashboard/assignments/${assignmentId}`);
  return { assignmentId };
}
