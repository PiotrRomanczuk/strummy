import { z } from 'zod';
import { StudentIntakeFieldsSchema } from './StudentIntakeSchema';

/** Body of PUT /api/users/[id]; every field is optional (a partial update). */
export const UserEditSchema = z
  .object({
    full_name: z.string().optional(),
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
  .merge(StudentIntakeFieldsSchema);

export type UserEditInput = z.infer<typeof UserEditSchema>;
