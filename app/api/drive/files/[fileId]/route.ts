import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { UpdateDriveFileInputSchema } from '@/schemas/DriveFileSchema';
import { deleteFileFromDrive } from '@/lib/services/google-drive';
import { withApiAuth, type WithApiAuthOptions } from '@/lib/auth/withApiAuth';
import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { createLogger } from '@/lib/logger';

const log = createLogger('DriveFileAPI');

type RouteParams = { params: Promise<{ fileId: string }> };

/** Staff only; the gate also refuses a demo account on PATCH and DELETE. */
const STAFF: WithApiAuthOptions = { requiredRole: ['admin', 'teacher'] };

/**
 * The file's Drive id and author, read BEFORE anything is changed: RLS
 * refusing an update changes 0 rows without an error. Null = no such file.
 */
async function loadFile(fileId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('drive_files')
    .select('google_drive_file_id, uploaded_by')
    .eq('id', fileId)
    .is('deleted_at', null)
    .maybeSingle();
  return data;
}

/**
 * GET /api/drive/files/[fileId]
 * Get metadata for a specific file
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  // Any signed-in, active caller; which rows they get is the table's policies.
  return withApiAuth(request, () => readFile(params));
}

async function readFile(params: RouteParams['params']) {
  try {
    const { fileId } = await params;
    const supabase = await createClient();

    // Fetch file (RLS handles permission checks)
    const { data: file, error } = await supabase
      .from('drive_files')
      .select(
        'id, uploaded_by, entity_type, entity_id, google_drive_file_id, google_drive_folder_id, file_type, filename, title, description, mime_type, file_size_bytes, metadata, visibility, display_order, created_at, updated_at, deleted_at'
      )
      .eq('id', fileId)
      .is('deleted_at', null)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json({ error: 'File not found' }, { status: 404 });
      }
      log.error('Error fetching file', { code: error.code, fileId });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }

    return NextResponse.json({ file });
  } catch (error) {
    log.error('Unexpected error fetching file', { error });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * PATCH /api/drive/files/[fileId]
 * Update file metadata. Its uploader or an admin.
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  return withApiAuth(request, STAFF, async ({ user, roles }) => {
    try {
      const { fileId } = await params;

      const existing = await loadFile(fileId);
      if (!existing) return NextResponse.json({ error: 'File not found' }, { status: 404 });
      if (!mayChangeAuthored(existing.uploaded_by, user.id, roles.isAdmin)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const body = await request.json();
      const input = UpdateDriveFileInputSchema.parse(body);

      const supabase = await createClient();
      const { data: file, error } = await supabase
        .from('drive_files')
        .update(input)
        .eq('id', fileId)
        .is('deleted_at', null)
        .select()
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          return NextResponse.json({ error: 'File not found' }, { status: 404 });
        }
        log.error('Error updating file', { code: error.code, fileId });
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }

      log.info('File updated successfully', { fileId });
      return NextResponse.json({ file });
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
      }
      log.error('Unexpected error updating file', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/**
 * DELETE /api/drive/files/[fileId]
 * Delete file (soft delete in DB, hard delete from Drive). Its uploader or an admin.
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  return withApiAuth(request, STAFF, async ({ user, roles }) => {
    try {
      const { fileId } = await params;

      const file = await loadFile(fileId);
      if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 });
      if (!mayChangeAuthored(file.uploaded_by, user.id, roles.isAdmin)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Soft delete in database
      const supabase = await createClient();
      const { error: dbError } = await supabase
        .from('drive_files')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', fileId);

      if (dbError) {
        log.error('Error soft deleting file', { code: dbError.code, fileId });
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }

      // Hard delete from Google Drive
      try {
        await deleteFileFromDrive(user.id, file.google_drive_file_id);
      } catch (err) {
        log.warn('Could not delete file from Drive (may already be deleted)', { err, fileId });
      }

      log.info('File deleted successfully', { fileId });
      return NextResponse.json({ success: true });
    } catch (error) {
      log.error('Unexpected error deleting file', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
