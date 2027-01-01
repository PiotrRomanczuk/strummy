'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { guardDemoAI, guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { isAiEnabled } from '@/lib/config/ai';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { generateLessonSummary, sendLessonSummary } from '@/lib/services/lesson-summary';
import { saveLessonDraft } from '@/lib/services/lesson-summary-draft';
import { managedLessonClient } from '@/lib/services/lesson-transcript-draft-access';

/**
 * Server actions behind the "Podsumowanie lekcji" card. Same services and the
 * same owner check as /api/lessons/[id]/summary.
 */

export type SummaryActionResult =
  | { success: true; summary: string; sent?: boolean; isTemplate?: boolean }
  | { success: false; error: string };

const lessonIdSchema = z.string().uuid();
const textSchema = z.string().trim().min(1).max(4000);

async function accessFor(lessonId: string) {
  const user = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(user.isDevelopment);
  if (guard) return { ok: false as const, error: guard.error };
  if (!user.profileId || !lessonIdSchema.safeParse(lessonId).success)
    return { ok: false as const, error: 'Lesson not found' };
  const access = await managedLessonClient(lessonId, {
    profileId: user.profileId,
    roles: { isAdmin: user.isAdmin, isTeacher: user.isTeacher },
  });
  return access.ok
    ? { ...access, profileId: user.profileId, isDevelopment: user.isDevelopment }
    : { ok: false as const, error: access.error };
}

/** `seenText`: the saved text the teacher has on screen, see generateLessonSummary. */
export async function generateLessonSummaryAction(
  lessonId: string,
  seenText?: string | null
): Promise<SummaryActionResult> {
  const access = await accessFor(lessonId);
  if (!access.ok) return { success: false, error: access.error };
  // Filling in from the lesson asks no model, so only the AI path is closed to demo accounts.
  const demo = isAiEnabled() ? guardDemoAI(access.isDevelopment) : null;
  if (demo) return demo;
  const seen = typeof seenText === 'string' ? seenText : null;
  const result = await generateLessonSummary(access.supabase, lessonId, access.profileId, seen);
  revalidatePath(`/dashboard/lessons/${lessonId}`);
  return result.ok
    ? { success: true, summary: result.summary, isTemplate: result.isTemplate }
    : { success: false, error: result.message };
}

export async function saveLessonSummaryAction(
  lessonId: string,
  text: string
): Promise<SummaryActionResult> {
  const access = await accessFor(lessonId);
  if (!access.ok) return { success: false, error: access.error };
  const parsed = textSchema.safeParse(text);
  if (!parsed.success) return { success: false, error: 'Empty or too long' };
  await saveLessonDraft(access.supabase, lessonId, parsed.data);
  revalidatePath(`/dashboard/lessons/${lessonId}`);
  return { success: true, summary: parsed.data };
}

/** E-mails the text as shown in the editor to the student; a refused send saves nothing. */
export async function sendLessonSummaryAction(
  lessonId: string,
  text: string
): Promise<SummaryActionResult> {
  const access = await accessFor(lessonId);
  if (!access.ok) return { success: false, error: access.error };
  const parsed = textSchema.safeParse(text);
  if (!parsed.success) return { success: false, error: 'Empty or too long' };
  const result = await sendLessonSummary(access.supabase, lessonId, parsed.data);
  revalidatePath(`/dashboard/lessons/${lessonId}`);
  return result.ok
    ? { success: true, summary: result.summary, sent: result.sent }
    : { success: false, error: result.message };
}
