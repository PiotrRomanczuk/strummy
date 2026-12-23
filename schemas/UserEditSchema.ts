import { z } from 'zod';
import { StudentIntakeFieldsSchema } from './StudentIntakeSchema';
import { refineStartDate } from './StartDateSchema';

/** Body of PUT /api/users/[id]; every field is optional (a partial update). */
export const UserEditSchema = z
  .object({
    full_name: z.string().trim().min(1, 'Name cannot be empty').max(255).optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    phone: z.string().max(50).optional(),
    goals: z.string().max(5000).nullable().optional(),
    isAdmin: z.boolean().optional(),
    isTeacher: z.boolean().optional(),
    isStudent: z.boolean().optional(),
    isParent: z.boolean().optional(),
    isActive: z.boolean().optional(),
    parentId: z.string().uuid().nullable().optional(),
    studentStatus: z.enum(['active', 'archived']).optional(),
  })
  .merge(StudentIntakeFieldsSchema)
  .superRefine(refineStartDate);

export type UserEditInput = z.infer<typeof UserEditSchema>;
