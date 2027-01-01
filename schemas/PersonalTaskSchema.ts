import { z } from 'zod';

import { Constants } from '@/types/database.types';

/**
 * Input of the personal task board (`/dashboard/tasks`, table
 * `task_management`). Only these fields reach the database: the owner
 * (`profile_id`) always comes from the session, never from the client.
 */
export const PersonalTaskStatusEnum = z.enum(Constants.public.Enums.task_status);
export const PersonalTaskPriorityEnum = z.enum(Constants.public.Enums.task_priority);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

const fields = {
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).nullish(),
  due_date: isoDate.nullish(),
};

export const PersonalTaskCreateSchema = z.object({
  ...fields,
  status: PersonalTaskStatusEnum.default('OPEN'),
  priority: PersonalTaskPriorityEnum.default('MEDIUM'),
});

/** No defaults here: a missing field means "leave it as it is". */
export const PersonalTaskUpdateSchema = z
  .object({
    title: fields.title.optional(),
    description: fields.description,
    due_date: fields.due_date,
    status: PersonalTaskStatusEnum.optional(),
    priority: PersonalTaskPriorityEnum.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export type PersonalTaskCreate = z.input<typeof PersonalTaskCreateSchema>;
export type PersonalTaskUpdate = z.input<typeof PersonalTaskUpdateSchema>;
