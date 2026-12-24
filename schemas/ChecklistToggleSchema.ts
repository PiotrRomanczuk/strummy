import * as z from 'zod';

/** One tick on a homework checklist: which step of which homework, on or off. */
export const ChecklistToggleSchema = z.object({
  assignmentId: z.guid(),
  itemId: z.string().min(1).max(64),
  done: z.boolean(),
});
