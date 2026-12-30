/**
 * Exercises, videos and files of a song on the real database: any teacher adds
 * one, only whoever added it, or an admin, changes or removes it (owner
 * decision 2026-12-23; migration 20261224100000_song_content_author_writes).
 *
 * RLS refusing an update or a delete is not an error, it changes 0 rows, so
 * every refusal is read back with the service client. `song_videos` and
 * `drive_files` carry the AUTH user id of the uploader (`userId`),
 * `song_exercises` the PROFILE id of the author (`id`).
 *
 * @see lib/access/song-content-author.ts
 * @see app/actions/song-exercises.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { deleteSongExercise } from '@/app/actions/song-exercises';
import { apiRequest } from '@/lib/testing/rls/api-request';
import { GET as LIST } from './route';
import { GET as READ } from './[fileId]/route';
import { GET as STREAM } from './[fileId]/stream/route';

describeIfRls('song content — author or admin changes and removes', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const fileIds: string[] = [];
  let seq = 0;

  const videoRow = (uploadedBy: string) => ({
    song_id: songId,
    uploaded_by: uploadedBy,
    google_drive_file_id: `rls-video-${token}-${++seq}`,
    title: `RLS video ${token}`,
    filename: `rls-${token}.mp4`,
    mime_type: 'video/mp4',
  });
  const fileRow = (uploadedBy: string) => ({
    uploaded_by: uploadedBy,
    entity_type: 'song',
    entity_id: songId,
    google_drive_file_id: `rls-file-${token}-${++seq}`,
    file_type: 'pdf',
    filename: `rls-${token}.pdf`,
    mime_type: 'application/pdf',
    title: 'before',
  });
  const exerciseRow = (createdBy: string | null) => ({
    song_id: songId,
    recording_url: 'https://www.youtube.com/watch?v=bO28lB1uwp4',
    part_n: ++seq,
    name: `RLS exercise ${token}`,
    kind: 'riff',
    created_by: createdBy,
  });

  /** One row inserted by the service client (a fixture), returns its id. */
  const seed = async (table: string, row: Record<string, unknown>) => {
    const { data, error } = await fx.service.from(table).insert(row).select('id').single();
    if (error || !data) throw new Error(`seed ${table}: ${error?.message ?? 'no row'}`);
    if (table === 'drive_files') fileIds.push(data.id as string);
    return data.id as string;
  };
  const read = async (table: string, id: string) => {
    const { data } = await fx.service.from(table).select('*').eq('id', id).maybeSingle();
    return data as Record<string, unknown> | null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // The seeded accounts are demo accounts; the action refuses those on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong(`song-content-${token}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Videos and exercises go with the fixture song (on delete cascade); files have no song FK.
    if (fileIds.length > 0) await fx.service.from('drive_files').delete().in('id', fileIds);
    await fx.cleanup();
  });

  describe.each([
    ['song_videos', videoRow, { title: 'changed' }, 'title', `RLS video ${'%token%'}`],
    ['drive_files', fileRow, { title: 'changed' }, 'title', 'before'],
  ] as const)('%s', (table, make, patch, column, original) => {
    const expected = original.replace('%token%', token);

    it('a teacher adds one signed as themselves', async () => {
      const { data, error } = await fx.teacherA.client
        .from(table)
        .insert(make(fx.teacherA.userId))
        .select('id')
        .single();
      expect(error).toBeNull();
      if (table === 'drive_files') fileIds.push(data!.id);
      expect((await read(table, data!.id))?.uploaded_by).toBe(fx.teacherA.userId);
      await fx.service.from(table).delete().eq('id', data!.id);
    });

    it('another teacher cannot change or remove it, and cannot add one signed as the author', async () => {
      const id = await seed(table, make(fx.teacherA.userId));
      const updated = await fx.teacherB.client.from(table).update(patch).eq('id', id).select('id');
      expect(updated.data ?? []).toHaveLength(0);
      const removed = await fx.teacherB.client.from(table).delete().eq('id', id).select('id');
      expect(removed.data ?? []).toHaveLength(0);
      const row = await read(table, id);
      expect(row).not.toBeNull();
      expect(row?.[column]).toBe(expected);

      const forged = await fx.teacherB.client.from(table).insert(make(fx.teacherA.userId));
      expect(forged.error).not.toBeNull();
    });

    it('a student writes nothing', async () => {
      const id = await seed(table, make(fx.teacherA.userId));
      const added = await fx.studentA1.client.from(table).insert(make(fx.studentA1.userId));
      expect(added.error).not.toBeNull();
      const updated = await fx.studentA1.client.from(table).update(patch).eq('id', id).select('id');
      expect(updated.data ?? []).toHaveLength(0);
      const removed = await fx.studentA1.client.from(table).delete().eq('id', id).select('id');
      expect(removed.data ?? []).toHaveLength(0);
      expect((await read(table, id))?.[column]).toBe(expected);
    });

    it('the author changes and removes their own', async () => {
      const id = await seed(table, make(fx.teacherA.userId));
      const updated = await fx.teacherA.client.from(table).update(patch).eq('id', id).select('id');
      expect(updated.data ?? []).toHaveLength(1);
      expect((await read(table, id))?.[column]).toBe('changed');
      const removed = await fx.teacherA.client.from(table).delete().eq('id', id).select('id');
      expect(removed.data ?? []).toHaveLength(1);
      expect(await read(table, id)).toBeNull();
    });
  });

  describe('drive_files — where a file may be attached', () => {
    const attach = (who: 'teacherA' | 'teacherB', entity_type: string, entity_id: string) =>
      fx[who].client
        .from('drive_files')
        .insert({ ...fileRow(fx[who].userId), entity_type, entity_id })
        .select('id')
        .maybeSingle();
    const filesOn = async (entityId: string) => {
      const { data } = await fx.service.from('drive_files').select('id').eq('entity_id', entityId);
      (data ?? []).forEach((row) => fileIds.push(row.id));
      return (data ?? []).length;
    };

    it("a teacher attaches to their own student's lesson and profile, not to another teacher's", async () => {
      expect((await attach('teacherA', 'lesson', fx.lessonA.id)).error).toBeNull();
      expect((await attach('teacherA', 'profile', fx.studentA1.id)).error).toBeNull();

      expect((await attach('teacherB', 'lesson', fx.lessonA.id)).error?.code).toBe('42501');
      expect((await attach('teacherB', 'profile', fx.studentA1.id)).error?.code).toBe('42501');

      expect(await filesOn(fx.lessonA.id)).toBe(1);
      expect(await filesOn(fx.studentA1.id)).toBe(1);
    });

    it("the author cannot move their file onto another teacher's lesson", async () => {
      const id = await seed('drive_files', fileRow(fx.teacherA.userId));

      const moved = await fx.teacherA.client
        .from('drive_files')
        .update({ entity_type: 'lesson', entity_id: fx.lessonB.id })
        .eq('id', id)
        .select('id');

      expect(moved.error?.code).toBe('42501');
      expect(await read('drive_files', id)).toMatchObject({
        entity_type: 'song',
        entity_id: songId,
      });
    });
  });

  it('an author who no longer may attach there still removes their own file', async () => {
    // Seeded by the service role: teacher B never taught student A1, as if the student had moved on.
    const id = await seed('drive_files', {
      ...fileRow(fx.teacherB.userId),
      entity_type: 'profile',
      entity_id: fx.studentA1.id,
    });

    const renamed = await fx.teacherB.client
      .from('drive_files')
      .update({ title: 'still here' })
      .eq('id', id)
      .select('id');
    const removed = await fx.teacherB.client
      .from('drive_files')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    expect(renamed.error?.code).toBe('42501');
    expect(removed.error).toBeNull();
    expect(await read('drive_files', id)).toMatchObject({ title: 'before' });
    expect((await read('drive_files', id))?.deleted_at).not.toBeNull();
  });

  describe('reading through the routes', () => {
    it('refuses a visitor on the list, one file and the stream', async () => {
      const id = await seed('drive_files', fileRow(fx.teacherA.userId));
      const one = { params: Promise.resolve({ fileId: id }) };
      actAsAnonymous();

      expect((await LIST(apiRequest('/api/drive/files'))).status).toBe(401);
      expect((await READ(apiRequest(`/api/drive/files/${id}`), one)).status).toBe(401);
      expect((await STREAM(apiRequest(`/api/drive/files/${id}/stream`), one)).status).toBe(401);
    });

    it('a teacher reads a file; a student gets 404 for a private one', async () => {
      const id = await seed('drive_files', fileRow(fx.teacherA.userId));
      const one = () => ({ params: Promise.resolve({ fileId: id }) });

      await actAs(fx.teacherB);
      expect((await READ(apiRequest(`/api/drive/files/${id}`), one())).status).toBe(200);
      await actAs(fx.studentA1);
      expect((await READ(apiRequest(`/api/drive/files/${id}`), one())).status).toBe(404);
    });
  });

  describe('drive_files — who reads', () => {
    const readBy = async (who: 'teacherA' | 'teacherB' | 'studentA1', id: string) => {
      const { data, error } = await fx[who].client.from('drive_files').select('id').eq('id', id);
      expect(error).toBeNull();
      return (data ?? []).length === 1;
    };

    it.each(['lesson', 'profile'] as const)(
      "a file on a %s is read by that student's teacher, not by another one",
      async (entityType) => {
        const id = await seed('drive_files', {
          ...fileRow(fx.teacherA.userId),
          uploaded_by: null, // added by someone else, so only the student link counts
          entity_type: entityType,
          entity_id: entityType === 'lesson' ? fx.lessonA.id : fx.studentA1.id,
        });
        expect(await readBy('teacherA', id)).toBe(true);
        expect(await readBy('teacherB', id)).toBe(false);

        const one = { params: Promise.resolve({ fileId: id }) };
        await actAs(fx.teacherB);
        expect((await READ(apiRequest(`/api/drive/files/${id}`), one)).status).toBe(404);
        expect((await STREAM(apiRequest(`/api/drive/files/${id}/stream`), one)).status).toBe(404);
        const list = await LIST(apiRequest('/api/drive/files'));
        const { files } = (await list.json()) as { files: { id: string }[] };
        expect(files.map((file) => file.id)).not.toContain(id);
      }
    );

    it('whoever uploaded a file reads it also when the student is not theirs any more', async () => {
      const id = await seed('drive_files', {
        ...fileRow(fx.teacherB.userId),
        entity_type: 'profile',
        entity_id: fx.studentA1.id,
      });
      expect(await readBy('teacherB', id)).toBe(true);
    });
  });

  it('after the collaboration ended: files of the past lesson stay, those of the student go', async () => {
    const reads = async (entityType: string, entityId: string) => {
      const id = await seed('drive_files', {
        ...fileRow(fx.teacherA.userId),
        uploaded_by: null,
        entity_type: entityType,
        entity_id: entityId,
      });
      const { data, error } = await fx.teacherA.client
        .from('drive_files')
        .select('id')
        .eq('id', id);
      expect(error).toBeNull();
      return (data ?? []).length === 1;
    };
    const link = async (ended_at: string | null) => {
      const { data, error } = await fx.service
        .from('teacher_student_links')
        .update({ ended_at })
        .eq('teacher_id', fx.teacherA.id)
        .eq('student_id', fx.studentA1.id)
        .select('id');
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    };
    // A minute ahead: the end may not precede the start, whatever this machine's clock says.
    await link(new Date(Date.now() + 60_000).toISOString());
    try {
      expect(await reads('lesson', fx.lessonA.id)).toBe(true);
      expect(await reads('profile', fx.studentA1.id)).toBe(false);
    } finally {
      await link(null);
    }
  });

  // Storage is off on the dev stack, so the rule its policies ask is called directly.
  describe('may_write_song_cover — who writes a cover image', () => {
    const may = async (who: 'teacherA' | 'teacherB' | 'studentA1', name: string, owner: string) => {
      const { data, error } = await fx[who].client.rpc('may_write_song_cover', {
        p_name: name,
        p_owner_id: owner,
      });
      expect(error).toBeNull();
      return data;
    };

    it("a saved song's cover: only whoever added the song", async () => {
      await updateRow(fx.service, 'songs', songId, { created_by: fx.teacherA.id });
      const name = `${songId}/cover.png`;
      expect(await may('teacherA', name, fx.teacherA.userId)).toBe(true);
      expect(await may('teacherB', name, fx.teacherB.userId)).toBe(false);
      expect(await may('studentA1', name, fx.studentA1.userId)).toBe(false);
    });

    it('a cover uploaded before the song exists: whoever uploaded it', async () => {
      expect(await may('teacherA', `${token}.png`, fx.teacherA.userId)).toBe(true);
      expect(await may('teacherB', `${token}.png`, fx.teacherA.userId)).toBe(false);
      expect(await may('studentA1', `${token}.png`, fx.studentA1.userId)).toBe(false);
    });

    it('a demo account writes none', async () => {
      // A demo account is one with this domain (is_demo_account), not the flag.
      const { data, error } = await fx.service.auth.admin.createUser({
        email: `rls-demo-cover-${token}@strummy.app`,
        password: RLS_TEST_PASSWORD,
        email_confirm: true,
        user_metadata: rlsUserMetadata(),
      });
      if (error) throw error;
      try {
        await fx.service
          .from('profiles')
          .update({ is_teacher: true, is_student: false })
          .eq('user_id', data.user.id)
          .select('id')
          .single()
          .throwOnError();
        const client = await signInAs(`rls-demo-cover-${token}@strummy.app`, RLS_TEST_PASSWORD);
        const answer = await client.rpc('may_write_song_cover', {
          p_name: `${token}.png`,
          p_owner_id: data.user.id,
        });
        expect(answer).toMatchObject({ data: false, error: null });
      } finally {
        await fx.service.auth.admin.deleteUser(data.user.id);
      }
    });
  });

  describe('song_exercises and deleteSongExercise', () => {
    it('a teacher adds one signed as themselves; another teacher removes nothing', async () => {
      const { data, error } = await fx.teacherA.client
        .from('song_exercises')
        .insert(exerciseRow(fx.teacherA.id))
        .select('id')
        .single();
      expect(error).toBeNull();
      const removed = await fx.teacherB.client
        .from('song_exercises')
        .delete()
        .eq('id', data!.id)
        .select('id');
      expect(removed.data ?? []).toHaveLength(0);
      expect(await read('song_exercises', data!.id)).not.toBeNull();
    });

    it('an exercise with no author is not deletable by a teacher', async () => {
      const id = await seed('song_exercises', exerciseRow(null));
      const removed = await fx.teacherA.client
        .from('song_exercises')
        .delete()
        .eq('id', id)
        .select('id');
      expect(removed.data ?? []).toHaveLength(0);
      expect(await read('song_exercises', id)).not.toBeNull();
    });

    it('the action refuses another teacher and removes the author’s own exercise', async () => {
      const id = await seed('song_exercises', exerciseRow(fx.teacherA.id));
      await actAs(fx.teacherB);
      expect(await deleteSongExercise(id)).toEqual({ error: 'forbidden' });
      expect(await read('song_exercises', id)).not.toBeNull();
      await actAs(fx.teacherA);
      expect(await deleteSongExercise(id)).toEqual({ deleted: true });
      expect(await read('song_exercises', id)).toBeNull();
    });
  });
});
