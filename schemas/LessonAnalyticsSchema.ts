import * as z from 'zod';

/** Query string of `GET /api/lessons/analytics`. Dates are studio days, both ends included. */
export const LessonAnalyticsQuerySchema = z.object({
  teacherId: z.guid().optional(),
  studentId: z.guid().optional(),
  period: z.enum(['week', 'month', 'quarter', 'year']).default('month'),
  dateFrom: z.iso.date().optional(),
  dateTo: z.iso.date().optional(),
});

export type LessonAnalyticsQuery = z.infer<typeof LessonAnalyticsQuerySchema>;
