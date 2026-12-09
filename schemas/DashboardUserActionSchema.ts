import { z } from 'zod';
import { UUIDPattern } from './CommonSchema';

/**
 * Inputs of the dashboard user actions (`app/dashboard/actions.ts`). Server
 * actions take positional arguments, so each one parses its own; ids are
 * profile ids (uuid), addresses are compared the way GoTrue stores them.
 */

/** A `profiles.id`. */
export const ProfileIdSchema = UUIDPattern;

/** An address as a profile or an invite keeps it: trimmed, lower-case. */
export const ActionEmailSchema = z.string().trim().toLowerCase().email().max(254);

/** `inviteUser(email, fullName, role, phone)`; the address is passed on as given. */
export const InviteUserActionSchema = z.object({
  email: z.string().email().max(254),
  fullName: z.string().max(200),
  role: z.enum(['student', 'teacher', 'admin']),
  phone: z.string().max(40).optional(),
});

/** `getAuthEvents(filters)`: the admin log filters. */
export const AuthEventFiltersSchema = z.object({
  email: z.string().max(254).optional(),
  eventType: z.string().max(64).optional(),
  success: z.boolean().optional(),
  fromDate: z.string().max(64).optional(),
  toDate: z.string().max(64).optional(),
  limit: z.number().int().min(1).max(1000).optional(),
});
