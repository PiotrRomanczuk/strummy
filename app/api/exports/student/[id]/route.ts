import { NextResponse } from 'next/server';
import { z } from 'zod';

import { teachesStudent } from '@/lib/access/teacher-student-check';
import { apiErrorResponse } from '@/lib/api/error-response';
import { parseId } from '@/lib/api/validate-id';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';
import { exportFileName } from '@/lib/services/student-export/student-export.helpers';
import { buildStudentPdf } from '@/lib/services/student-export/student-export.pdf';
import { buildStudentXlsx } from '@/lib/services/student-export/student-export.xlsx';
import { loadStudentExport } from '@/lib/services/student-export/student-export-queries';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('student-export');

const FormatSchema = z.enum(['pdf', 'xlsx', 'json']);

const FILES = {
  pdf: { build: buildStudentPdf, type: 'application/pdf' },
  xlsx: {
    build: buildStudentXlsx,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
} as const;

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * An admin exports any student, a student themselves, a teacher the students
 * they teach. Roles add up: a teacher who also learns exports their own data.
 * Ids are profile ids, not auth ids (#1079).
 */
async function mayExport(
  client: Client,
  { roles, profileId }: AuthedProfile,
  studentId: string
): Promise<boolean> {
  if (roles.isAdmin) return true;
  if (roles.isStudent && profileId === studentId) return true;
  return roles.isTeacher && teachesStudent(client, profileId, studentId);
}

/** A student's lessons and repertoire: `?format=pdf` (default), `xlsx` or `json`. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApiAuth(request, async (authed) => {
    const parsed = parseId((await params).id, 'Student');
    if (!parsed.ok) return parsed.response;
    const format = FormatSchema.safeParse(new URL(request.url).searchParams.get('format') || 'pdf');
    if (!format.success) return apiErrorResponse('Unsupported format', 400);

    const client = await createClient();
    if (!(await mayExport(client, authed, parsed.id))) {
      return apiErrorResponse('Access denied', 403);
    }

    try {
      const data = await loadStudentExport(client, parsed.id);
      if (!data) return apiErrorResponse('Student not found', 404);
      if (format.data === 'json') return NextResponse.json(data);

      const now = new Date();
      const { build, type } = FILES[format.data];
      return new NextResponse(await build(data, now), {
        headers: {
          'Content-Type': type,
          'Content-Disposition': `attachment; filename="${exportFileName(data.student.full_name, format.data, now)}"`,
        },
      });
    } catch (error) {
      log.error('Student export failed', error, { format: format.data });
      return apiErrorResponse('Could not prepare the export', 500);
    }
  });
}
