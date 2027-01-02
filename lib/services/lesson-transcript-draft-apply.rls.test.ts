/**
 * `apply_lesson_draft` on the real database: an approved transcript draft is
 * written whole or not at all, a note it leaves empty keeps the teacher's own,
 * and only the service role may call it. Who may reach it through the app:
 * lib/testing/rls/lesson-draft-writes.rls.test.ts.
 */
import {
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import type { LessonDraftApply } from '@/schemas/LessonDraftApplySchema';

import { applyLessonDraft } from './lesson-transcript-draft-apply';

const NO_SKILL = '44444444-4444-4444-8444-444444444444';
const EMPTY: LessonDraftApply = {
  lessonTitle: null,
  notes: '',
  markCompleted: false,
  songs: [],
  assignment: null,
  skills: [],
};
const HOMEWORK = {
  title: 'Zadanie ze szkicu',
  description: '',
  checklist: ['Znajdź akordy'],
  songId: null,
  dueDate: null,
  dailyTargetMinutes: 10,
  submissionType: 'self_report' as const,
};

describeIfRls('apply_lesson_draft', () => {
  let fx: TwoTeacherFixture;
  let lessonId = '';
  let songId = '';
  let skillId = '';

  const rows = async (table: string, columns: string, match: Record<string, string>) => {
    const { data, error } = await fx.service.from(table).select(columns).match(match);
    if (error) throw new Error(`${table} read failed: ${error.message}`);
    return data as unknown as Record<string, unknown>[];
  };
  const seedLesson = (values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: '',
      notes: 'Notatka nauczyciela\n',
      scheduled_at: '2030-05-20T16:00:00Z',
      ...values,
    });
  const lesson = () => rows('lessons', 'title, notes, status, updated_at', { id: lessonId });
  const draftStatus = () =>
    rows('lesson_transcripts', 'draft_status, draft_applied_at', { lesson_id: lessonId });
  const lessonSongs = () => rows('lesson_songs', 'song_id, status, notes', { lesson_id: lessonId });
  const skills = () =>
    rows('student_skills', 'status, notes', { student_id: fx.studentA1.id, skill_id: skillId });
  const homework = () =>
    rows('assignments', 'title, description, checklist, due_date, student_id, teacher_id', {
      lesson_id: lessonId,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('draft apply');
    skillId = await seedRow(fx.service, 'skills', {
      name: `RLS draft apply ${Date.now().toString(36)}`,
      category: 'Technique',
    });
  }, 60_000);

  // Lessons, transcripts, homework and assessments go with the accounts.
  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [], async () => {
      const { error } = await fx.service.from('skills').delete().eq('id', skillId);
      if (error) throw new Error(`skill: ${error.message}`);
    });
  }, 60_000);

  beforeEach(async () => {
    lessonId = await seedLesson();
    await seedRow(fx.service, 'lesson_transcripts', {
      lesson_id: lessonId,
      source: 'paste',
      body: 'Zapis',
      draft_status: 'ready',
    });
  });

  it('writes the lesson, songs, homework and skills, due at the next lesson that takes place', async () => {
    await seedLesson({ scheduled_at: '2030-05-27T16:00:00Z', status: 'CANCELLED' });
    await seedLesson({ scheduled_at: '2030-06-10T16:00:00Z' });
    const title = rlsSongTitle('from a draft');
    const input: LessonDraftApply = {
      lessonTitle: 'Power chordy',
      notes: ' Ze szkicu ',
      markCompleted: true,
      songs: [
        { songId, newSong: null, status: 'started', notes: ' lżej ' },
        { songId: null, newSong: { title, author: null }, status: 'to_learn', notes: '' },
      ],
      assignment: HOMEWORK,
      skills: [{ skillId, status: 'developing', note: 'Pilnuj kciuka' }],
    };
    try {
      expect(await applyLessonDraft(fx.service, lessonId, input)).toMatchObject({
        ok: true,
        newSongs: 1,
      });

      expect(await lesson()).toEqual([
        expect.objectContaining({
          title: 'Power chordy',
          notes: 'Notatka nauczyciela\n\nZe szkicu',
          status: 'COMPLETED',
        }),
      ]);
      const [created] = await rows('songs', 'id, is_draft, created_by', { title });
      expect(created).toMatchObject({ is_draft: true, created_by: fx.teacherA.id });
      expect(await lessonSongs()).toEqual(
        expect.arrayContaining([
          { song_id: songId, status: 'started', notes: 'lżej' },
          { song_id: created.id, status: 'to_learn', notes: null },
        ])
      );
      expect(await homework()).toEqual([
        {
          title: HOMEWORK.title,
          description: null,
          checklist: [{ id: expect.any(String), text: 'Znajdź akordy', done: false }],
          due_date: '2030-06-10',
          student_id: fx.studentA1.id,
          teacher_id: fx.teacherA.id,
        },
      ]);
      expect(await skills()).toEqual([{ status: 'developing', notes: 'Pilnuj kciuka' }]);
      expect(await draftStatus()).toEqual([
        { draft_status: 'applied', draft_applied_at: expect.any(String) },
      ]);
    } finally {
      await fx.service.from('songs').delete().eq('title', title);
    }
  });

  it('writes nothing when the last step fails, and the draft can be applied again', async () => {
    const before = await lesson();
    const title = rlsSongTitle('from a failed draft');
    const input: LessonDraftApply = {
      lessonTitle: 'Nowy temat',
      notes: 'Ze szkicu',
      markCompleted: true,
      songs: [
        { songId, newSong: null, status: 'started', notes: '' },
        { songId: null, newSong: { title, author: null }, status: 'to_learn', notes: '' },
      ],
      assignment: HOMEWORK,
      skills: [{ skillId: NO_SKILL, status: 'developing', note: '' }],
    };

    expect(await applyLessonDraft(fx.service, lessonId, input)).toEqual({
      ok: false,
      code: 'write_failed',
      message: 'The draft was not saved and nothing was changed',
    });
    expect(await lesson()).toEqual(before);
    expect(await lessonSongs()).toEqual([]);
    expect(await rows('songs', 'id', { title })).toEqual([]);
    expect(await homework()).toEqual([]);
    expect(await rows('notification_queue', 'id', { entity_id: lessonId })).toEqual([]);
    expect(await draftStatus()).toEqual([{ draft_status: 'ready', draft_applied_at: null }]);

    const corrected = { ...EMPTY, notes: 'Ze szkicu' };
    expect(await applyLessonDraft(fx.service, lessonId, corrected)).toMatchObject({ ok: true });
  });

  it('keeps the stored note of a song and a skill when the draft brings none', async () => {
    await seedRow(fx.service, 'lesson_songs', {
      lesson_id: lessonId,
      song_id: songId,
      status: 'to_learn',
      notes: 'Uwaga do utworu',
    });
    await fx.service
      .from('student_skills')
      .delete()
      .match({ student_id: fx.studentA1.id, skill_id: skillId });
    await seedRow(fx.service, 'student_skills', {
      student_id: fx.studentA1.id,
      skill_id: skillId,
      status: 'developing',
      notes: 'Uwaga nauczyciela',
    });
    const input = (note: string): LessonDraftApply => ({
      ...EMPTY,
      songs: [{ songId, newSong: null, status: 'started', notes: note }],
      skills: [{ skillId, status: 'progressing', note }],
    });

    expect(await applyLessonDraft(fx.service, lessonId, input('  '))).toMatchObject({ ok: true });
    expect(await lessonSongs()).toEqual([
      { song_id: songId, status: 'started', notes: 'Uwaga do utworu' },
    ]);
    expect(await skills()).toEqual([{ status: 'progressing', notes: 'Uwaga nauczyciela' }]);

    const ready = { draft_status: 'ready' };
    await fx.service.from('lesson_transcripts').update(ready).eq('lesson_id', lessonId);
    expect(await applyLessonDraft(fx.service, lessonId, input('Nowa'))).toMatchObject({ ok: true });
    expect(await lessonSongs()).toEqual([{ song_id: songId, status: 'started', notes: 'Nowa' }]);
    expect(await skills()).toEqual([{ status: 'progressing', notes: 'Nowa' }]);
  });

  it('applies once when called twice at the same time', async () => {
    const input = { ...EMPTY, notes: 'Ze szkicu', assignment: HOMEWORK };
    const results = await Promise.all([
      applyLessonDraft(fx.service, lessonId, input),
      applyLessonDraft(fx.service, lessonId, input),
    ]);
    expect(results.map((r) => (r.ok ? 'ok' : r.code)).sort()).toEqual(['not_ready', 'ok']);
    expect((await lesson())[0].notes).toBe('Notatka nauczyciela\n\nZe szkicu');
    expect(await homework()).toHaveLength(1);
  });

  it('leaves the lesson row alone when the draft has nothing for it', async () => {
    const before = await lesson();
    expect(await applyLessonDraft(fx.service, lessonId, EMPTY)).toMatchObject({ ok: true });
    expect(await lesson()).toEqual(before);
  });

  it('does not find a deleted lesson', async () => {
    await updateRow(fx.service, 'lessons', lessonId, { deleted_at: '2030-01-01T00:00:00Z' });
    expect(await applyLessonDraft(fx.service, lessonId, EMPTY)).toMatchObject({
      code: 'not_found',
    });
  });

  it.each([
    ["the lesson's teacher", () => fx.teacherA.client],
    ['another teacher', () => fx.teacherB.client],
    ['the student', () => fx.studentA1.client],
  ])('is not callable by %s', async (_who, client) => {
    const { error } = await client().rpc('apply_lesson_draft', {
      p_lesson_id: lessonId,
      p_draft: EMPTY,
    });
    expect(error?.code).toBe('42501');
    expect(await draftStatus()).toEqual([{ draft_status: 'ready', draft_applied_at: null }]);
  });
});
