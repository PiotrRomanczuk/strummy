/**
 * RLS-real coverage for `songs` (spec 01 → `songs_select_policy`,
 * migration `20251208000000_restrict_student_songs`).
 *
 * Policy under test:
 *   - admin / teacher  → see every non-deleted song.
 *   - student          → see a song ONLY if a `lesson_songs → lessons` row
 *                        ties it to `auth.uid()` (their Repertoire surface).
 *
 * Pattern mirrors `core-tables.rls.test.ts`: seed two isolated tenants, link
 * one song to each tenant's lesson, then drive real authenticated clients
 * through RLS to prove a student cannot see the other tenant's song.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`):
 * `RLS_TEST_SUPABASE_URL` + `RLS_TEST_SERVICE_ROLE_KEY` + `RLS_TEST_ANON_KEY`
 * pointing at a Supabase branch (never production).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import {
  describeIfRls,
  seedTwoTeachers,
  createSignedInRlsUser,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

async function seedSong(service: SupabaseClient, title: string): Promise<string> {
  // `songs` requires author/level/key/ultimate_guitar_link (NOT NULL) and must
  // be non-draft so the student SELECT policy applies (is_draft = FALSE).
  const { data, error } = await service
    .from('songs')
    .insert({
      title,
      author: 'RLS fixture',
      level: 'beginner',
      key: 'C',
      ultimate_guitar_link: 'https://example.com/rls-fixture',
      is_draft: false,
    })
    .select('id')
    .single();
  if (error || !data) {
    throw new Error(`seed song failed: ${error?.message ?? 'no row returned'}`);
  }
  return (data as { id: string }).id;
}

describeIfRls('songs RLS — teacher/admin see all; student sees only lesson-linked', () => {
  let fx: TwoTeacherFixture;
  let songA = '';
  let songB = '';
  let admin: SeededUser | null = null;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { service, lessonA, lessonB } = fx;

    songA = await seedSong(service, 'RLS song A');
    songB = await seedSong(service, 'RLS song B');

    // Link songA → lessonA (studentA1) and songB → lessonB (studentB1).
    const { error: lsErr } = await service.from('lesson_songs').insert([
      { lesson_id: lessonA.id, song_id: songA },
      { lesson_id: lessonB.id, song_id: songB },
    ]);
    if (lsErr) {
      throw new Error(`seed lesson_songs failed: ${lsErr.message}`);
    }

    // An admin user (the shared two-teacher fixture only seeds teachers and
    // students) — seeded through the real handle_new_user trigger.
    const adminTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    admin = await createSignedInRlsUser(service, 'admin', adminTag);
  }, 30_000);

  afterAll(async () => {
    // songs have no FK to auth users, so delete them explicitly. The auth-user
    // cleanup cascades lessons + lesson_songs.
    const songIds = [songA, songB].filter(Boolean);
    if (fx?.service && songIds.length) {
      await fx.service.from('songs').delete().in('id', songIds);
    }
    if (fx?.service && admin) {
      // deleteUser takes the AUTH uid, not the profile id.
      await fx.service.auth.admin.deleteUser(admin.userId);
    }
    await fx?.cleanup();
  });

  describe('teacher', () => {
    it('teacher A sees every non-deleted song (no student scoping)', async () => {
      const { data } = await fx.teacherA.client.from('songs').select('id').in('id', [songA, songB]);
      const ids = (data ?? []).map((r) => r.id).sort();
      expect(ids).toEqual([songA, songB].sort());
    });
  });

  describe('admin', () => {
    it('admin sees every non-deleted song', async () => {
      const { data } = await admin!.client.from('songs').select('id').in('id', [songA, songB]);
      const ids = (data ?? []).map((r) => r.id).sort();
      expect(ids).toEqual([songA, songB].sort());
    });
  });

  describe('student', () => {
    // Canonical songs model (20260718090100 rebuild, re-asserted by
    // 20260727130000): the library is SHARED — any authenticated user reads
    // every non-deleted song via songs_select_active. The legacy per-lesson
    // student scoping these tests used to encode was dropped with the stale
    // policy set.
    it('student A1 sees every non-deleted song (shared library)', async () => {
      const { data } = await fx.studentA1.client
        .from('songs')
        .select('id')
        .in('id', [songA, songB]);
      const ids = (data ?? []).map((r) => r.id).sort();
      expect(ids).toEqual([songA, songB].sort());
    });

    it('student A1 CANNOT see a soft-deleted song', async () => {
      const { error: delError } = await fx.service
        .from('songs')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', songB);
      expect(delError).toBeNull();

      const { data } = await fx.studentA1.client
        .from('songs')
        .select('id')
        .eq('id', songB)
        .maybeSingle();
      expect(data).toBeNull();
    });
  });
});

describeIfRls('songs RLS — a draft is for staff, and for the student it was given to', () => {
  let fx: TwoTeacherFixture;
  const drafts = { loose: '', inRepertoire: '', inLesson: '' };

  const visibleTo = async (client: SupabaseClient) => {
    const { data } = await client.from('songs').select('id').in('id', Object.values(drafts));
    return (data ?? []).map((row) => row.id).sort();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const key of Object.keys(drafts) as (keyof typeof drafts)[]) {
      drafts[key] = await fx.seedSong(`draft-${key}`);
    }
    const marked = await fx.service
      .from('songs')
      .update({ is_draft: true })
      .in('id', Object.values(drafts));
    if (marked.error) throw new Error(`mark drafts failed: ${marked.error.message}`);
    const given = await fx.service.from('student_repertoire').insert({
      student_id: fx.studentA1.id,
      song_id: drafts.inRepertoire,
      assigned_by: fx.teacherA.id,
    });
    const taught = await fx.service
      .from('lesson_songs')
      .insert({ lesson_id: fx.lessonA.id, song_id: drafts.inLesson });
    if (given.error || taught.error) {
      throw new Error(`seed links failed: ${given.error?.message ?? taught.error?.message}`);
    }
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('both teachers see every draft', async () => {
    const all = Object.values(drafts).sort();
    expect(await visibleTo(fx.teacherA.client)).toEqual(all);
    expect(await visibleTo(fx.teacherB.client)).toEqual(all);
  });

  it('a student sees only the drafts in their repertoire or lessons', async () => {
    expect(await visibleTo(fx.studentA1.client)).toEqual(
      [drafts.inRepertoire, drafts.inLesson].sort()
    );
  });

  it('another student sees none of them', async () => {
    expect(await visibleTo(fx.studentB1.client)).toEqual([]);
  });

  it('a student cannot give themselves a draft through add_song_to_my_repertoire', async () => {
    const taken = await fx.studentB1.client.rpc('add_song_to_my_repertoire', {
      p_song_id: drafts.loose,
    });
    expect(taken.error).not.toBeNull();
    const { data } = await fx.service
      .from('student_repertoire')
      .select('id')
      .eq('student_id', fx.studentB1.id)
      .eq('song_id', drafts.loose);
    expect(data).toEqual([]);
    expect(await visibleTo(fx.studentB1.client)).toEqual([]);

    // A draft the teacher already gave comes back as the existing entry.
    const own = await fx.studentA1.client.rpc('add_song_to_my_repertoire', {
      p_song_id: drafts.inRepertoire,
    });
    expect(own.error).toBeNull();
    expect(own.data).toMatchObject({ song_id: drafts.inRepertoire, added_by_student: false });
  });

  it("a draft's sections are readable only where the draft is", async () => {
    const seeded = await fx.service.from('song_sections').insert([
      { song_id: drafts.loose, section_type: 'verse', order_position: 1 },
      { song_id: drafts.inRepertoire, section_type: 'verse', order_position: 1 },
    ]);
    expect(seeded.error).toBeNull();
    const sectionsFor = async (client: SupabaseClient) => {
      const { data } = await client
        .from('song_sections')
        .select('song_id')
        .in('song_id', [drafts.loose, drafts.inRepertoire]);
      return (data ?? []).map((row) => row.song_id).sort();
    };

    expect(await sectionsFor(fx.studentA1.client)).toEqual([drafts.inRepertoire]);
    expect(await sectionsFor(fx.studentB1.client)).toEqual([]);
    expect(await sectionsFor(fx.teacherB.client)).toEqual(
      [drafts.loose, drafts.inRepertoire].sort()
    );
  });

  it('a published song is visible to every student again', async () => {
    const published = await fx.service
      .from('songs')
      .update({ is_draft: false })
      .eq('id', drafts.loose);
    expect(published.error).toBeNull();

    expect(await visibleTo(fx.studentB1.client)).toEqual([drafts.loose]);
  });
});
