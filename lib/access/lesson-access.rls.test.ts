/**
 * Who may read, edit and delete one lesson — on the real dev database.
 *
 * Five people × three operations, through the code the pages, actions and API
 * routes run: the owner lookup with each person's own RLS client (read), the
 * real `updateLessonAction` under a real session (edit), and the DELETE
 * handler (delete). Only admin and the lesson's teacher edit or delete; the
 * lesson's student reads; the other teacher and the other student see nothing.
 *
 * @see lib/access/lesson-access.ts
 */
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { updateLessonAction } from '@/app/actions/lesson-edit';
import { updateLessonSongStatus, updateLessonSongNotes } from '@/app/dashboard/lessons/actions';
import { deleteLessonHandler } from '@/app/api/lessons/handlers';
import { canEditLesson, canViewLesson, loadLessonParties } from './lesson-access';

type Person = 'admin' | 'teacherA' | 'teacherB' | 'studentA1' | 'studentB1';
const ROLES: Record<Person, { isAdmin: boolean; isTeacher: boolean; isStudent: boolean }> = {
  admin: { isAdmin: true, isTeacher: false, isStudent: false },
  teacherA: { isAdmin: false, isTeacher: true, isStudent: false },
  teacherB: { isAdmin: false, isTeacher: true, isStudent: false },
  studentA1: { isAdmin: false, isTeacher: false, isStudent: true },
  studentB1: { isAdmin: false, isTeacher: false, isStudent: true },
};
const PEOPLE = Object.keys(ROLES) as Person[];
// lessonA = teacher A with student A1.
const MAY_READ: Person[] = ['admin', 'teacherA', 'studentA1'];
const MAY_CHANGE: Person[] = ['admin', 'teacherA'];

describeIfRls('lesson owner checks — five roles × read / edit / delete', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  const person = (p: Person): SeededUser => (p === 'admin' ? admin : fx[p]);
  const viewer = (p: Person) => ({ profileId: person(p).id, ...ROLES[p] });
  const lessonRow = async () =>
    (await fx.service.from('lessons').select('title, deleted_at').eq('id', fx.lessonA.id).single())
      .data;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'lesson-access');
    // Fixture users are demo accounts, which the write guard refuses before any owner check.
    for (const p of PEOPLE) {
      await updateRow(fx.service, 'profiles', person(p).id, { is_development: false });
    }
    songId = await fx.seedSong('lesson-access');
    await seedRow(fx.service, 'lesson_songs', {
      lesson_id: fx.lessonA.id,
      song_id: songId,
      status: 'to_learn',
    });
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it.each(PEOPLE)('read: %s', async (p) => {
    const parties = await loadLessonParties(person(p).client as never, fx.lessonA.id);
    const mayRead = MAY_READ.includes(p);
    expect(parties !== null && canViewLesson(viewer(p), parties)).toBe(mayRead);
  });

  it.each(PEOPLE)('second layer, even if RLS let the row through: %s', async (p) => {
    const parties = await loadLessonParties(fx.service as never, fx.lessonA.id);
    expect(parties).not.toBeNull();
    expect(canViewLesson(viewer(p), parties!)).toBe(MAY_READ.includes(p));
    expect(canEditLesson(viewer(p), parties!)).toBe(MAY_CHANGE.includes(p));
  });

  it.each(PEOPLE)('edit through updateLessonAction: %s', async (p) => {
    const title = `edited by ${p} ${Date.now()}`;
    await actAs(person(p));
    const result = await updateLessonAction(fx.lessonA.id, {
      title,
      scheduledAt: fx.lessonA.scheduled_at,
    });
    const mayEdit = MAY_CHANGE.includes(p);
    expect('lessonId' in result).toBe(mayEdit);
    expect((await lessonRow())?.title === title).toBe(mayEdit);
  });

  it.each(PEOPLE)('song stage and song note: %s', async (p) => {
    await actAs(person(p));
    const mayEdit = MAY_CHANGE.includes(p);
    const stage = updateLessonSongStatus(fx.lessonA.id, songId, 'started');
    if (mayEdit) await expect(stage).resolves.toBeUndefined();
    else await expect(stage).rejects.toThrow();

    const note = await updateLessonSongNotes(fx.lessonA.id, songId, `note by ${p}`);
    expect('success' in note).toBe(mayEdit);
  });

  it.each(PEOPLE)('delete through the DELETE handler: %s', async (p) => {
    const result = await deleteLessonHandler(
      person(p).client as never,
      { id: person(p).userId },
      { ...ROLES[p], profileId: person(p).id },
      fx.lessonA.id
    );
    const mayDelete = MAY_CHANGE.includes(p);
    expect(result.status).toBe(mayDelete ? 200 : p.startsWith('student') ? 403 : 404);
    expect((await lessonRow())?.deleted_at !== null).toBe(mayDelete);
    await fx.service.from('lessons').update({ deleted_at: null }).eq('id', fx.lessonA.id);
  });
});
