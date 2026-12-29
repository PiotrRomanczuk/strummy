import { test, expect } from '../fixtures';
import { IS_AI_ENABLED } from '../helpers/ai';
import {
  fetchMessageBody,
  isMailpitSmtpConfigured,
  MAILPIT_SMTP_REQUIRED,
  waitForEmail,
} from '../helpers/mailpit';
import { adminClient, getStudentId, getTeacherId, studentEmail } from '../helpers/seed-ids';

/**
 * F04 — Lesson content: song, stage, notes → student sees them → recap mail.
 *
 * Two songs: SONG is attached through the UI in F04.1; SEEDED_SONG is attached
 * in `beforeAll` so F04.2 and F04.4 do not depend on F04.1 having passed.
 */
const RUN = Date.now();
const SONG = `E2E Flow Content Song ${RUN}`;
const SEEDED_SONG = `E2E Flow Seeded Song ${RUN}`;
const LESSON = `E2E Flow Content Lesson ${RUN}`;

test.describe('F04 lesson content', { tag: ['@flow'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let songId = '';
  let seededSongId = '';
  let lessonId = '';
  let studentId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const [teacherId, sid] = await Promise.all([getTeacherId(db), getStudentId(db)]);
    studentId = sid;
    const { data: songs, error: songError } = await db
      .from('songs')
      .insert([
        { title: SONG, author: 'E2E Flow', level: 'beginner', key: 'G' },
        { title: SEEDED_SONG, author: 'E2E Flow', level: 'beginner', key: 'C' },
      ])
      .select('id, title');
    if (songError || !songs) throw new Error(`seed songs: ${songError?.message}`);
    songId = songs.find((s) => s.title === SONG)!.id;
    seededSongId = songs.find((s) => s.title === SEEDED_SONG)!.id;
    const { data: lesson, error: lessonError } = await db
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: LESSON,
        scheduled_at: '2030-05-05T10:00:00Z',
        status: 'SCHEDULED',
      })
      .select('id')
      .single();
    if (lessonError || !lesson) throw new Error(`seed lesson: ${lessonError?.message}`);
    lessonId = lesson.id;
    const { error: linkError } = await db
      .from('lesson_songs')
      .insert({ lesson_id: lessonId, song_id: seededSongId, status: 'to_learn' });
    if (linkError) throw new Error(`seed lesson_songs: ${linkError.message}`);
  });
  test.afterAll(async () => {
    const db = adminClient();
    await db.from('lesson_songs').delete().eq('lesson_id', lessonId);
    // F04.6 leaves the student (and the linked parent) a mail log row and an inbox row.
    await db.from('notification_log').delete().eq('entity_id', lessonId);
    await db.from('in_app_notifications').delete().eq('entity_id', lessonId);
    await db.from('lessons').delete().eq('id', lessonId);
    await db.from('songs').delete().in('id', [songId, seededSongId]);
  });

  test('F04.1 teacher attaches a song to the lesson', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    // "+ Add song" opens the searchable song picker (LessonDetail.AddSong.tsx →
    // SongSelect); picking an option saves and refreshes.
    await page.getByRole('button', { name: 'Add song' }).filter({ visible: true }).first().click();
    const picker = page.getByRole('dialog');
    await picker.getByRole('textbox').fill(SONG);
    await picker.getByRole('option', { name: new RegExp(SONG) }).click();
    await expect(
      page.locator('main').getByText(SONG).filter({ visible: true }).first()
    ).toBeVisible({ timeout: 15_000 });

    const { count } = await adminClient()
      .from('lesson_songs')
      .select('id', { count: 'exact', head: true })
      .eq('lesson_id', lessonId)
      .eq('song_id', songId);
    expect(count).toBe(1);
  });

  test('F04.2 teacher sets the stage and it persists', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    // The innermost block holding both the seeded song's link and its stepper.
    const started = page.getByRole('button', { name: 'Set status to Started' });
    const entry = page
      .locator('main div')
      .filter({ has: page.locator(`a[href$="/dashboard/songs/${seededSongId}"]`) })
      .filter({ has: started })
      .last();
    await entry.getByRole('button', { name: 'Set status to Started' }).click();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from('lesson_songs')
              .select('status')
              .eq('lesson_id', lessonId)
              .eq('song_id', seededSongId)
              .single()
          ).data?.status,
        { timeout: 10_000 }
      )
      .toBe('started');
  });

  test('F04.3 teacher writes lesson notes', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    // The phone composition renders its own notes field (hidden by CSS at this width).
    const notes = page
      .getByPlaceholder(/lesson plan|goals|observations/i)
      .filter({ visible: true })
      .first();
    await notes.fill(`Work on the G chord ${RUN}`);
    await notes.blur();
    await expect
      .poll(
        async () =>
          (await adminClient().from('lessons').select('notes').eq('id', lessonId).single()).data
            ?.notes,
        { timeout: 15_000 }
      )
      .toContain(`G chord ${RUN}`);
  });

  test('F04.4 the student sees the song, its stage and the notes on the lesson', async ({
    page,
    loginAs,
  }) => {
    // Written here too, so this step holds even if F04.2 or F04.3 failed.
    const db = adminClient();
    const notes = await db
      .from('lessons')
      .update({ notes: `Work on the G chord ${RUN}` })
      .eq('id', lessonId);
    expect(notes.error).toBeNull();
    const stage = await db
      .from('lesson_songs')
      .update({ status: 'started' })
      .eq('lesson_id', lessonId)
      .eq('song_id', seededSongId);
    expect(stage.error).toBeNull();
    await loginAs('student');
    await page.goto(`/dashboard/lessons/${lessonId}`);
    const main = page.locator('main');
    await expect(main.getByText(SEEDED_SONG).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    // The song F04.1 attached is still "To learn", so the only "Started" is this one's.
    await expect(
      main.getByText('Started', { exact: true }).filter({ visible: true }).first()
    ).toBeVisible();
    await expect(main.getByText(`G chord ${RUN}`).filter({ visible: true }).first()).toBeVisible();
  });

  test('F04.5 a completed lesson shows the summary card, not the old recap button', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);
    // The teacher completes the lesson from the edit form (this is the write
    // that the track_lesson_changes trigger used to reject with an enum error).
    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${lessonId}/edit`);
    await page
      .getByRole('group', { name: 'Status' })
      .getByRole('button', { name: 'Completed' })
      .click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForURL(new RegExp(`/dashboard/lessons/${lessonId}$`), { timeout: 20_000 });
    await expect
      .poll(
        async () =>
          (await adminClient().from('lessons').select('status').eq('id', lessonId).single()).data
            ?.status,
        { timeout: 10_000 }
      )
      .toBe('COMPLETED');

    // The "Recap email" button was removed in #948 (bc33324d). A completed lesson
    // now shows the summary card; the generic lesson_recap stays in-app until the
    // teacher sends a summary, so completing alone sends no mail.
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await expect(page.getByRole('button', { name: 'Recap email' })).toHaveCount(0);
    // The card renders in both the phone and the desktop layout (one hidden by
    // CSS); its title is Lessons.summaryTitle, locale follows the cookie.
    await expect(
      page
        .getByTestId('lesson-summary-card')
        .filter({ visible: true })
        .first()
        .getByText(/Podsumowanie lekcji|Lesson summary/)
        .first()
    ).toBeVisible({ timeout: 15_000 });

    // With AI off (the default) the card is written by hand or filled in from the lesson.
    if (!IS_AI_ENABLED) {
      const card = page.getByTestId('lesson-summary-card').filter({ visible: true }).first();
      const field = card.getByRole('textbox');
      await expect(field).toHaveValue('');
      await expect(async () => {
        // The button leaves once the field has text, so a slow answer must not be clicked for again.
        const fill = card.getByRole('button', { name: 'Fill in from the lesson' });
        if (await fill.isVisible()) await fill.click({ timeout: 2_000 });
        await expect(field).toHaveValue(new RegExp(SEEDED_SONG), { timeout: 5_000 });
      }).toPass({ timeout: 20_000 });
      // F04.6 starts from its own text, so the draft made here must not stay.
      const { error } = await adminClient()
        .from('lesson_summary_drafts')
        .delete()
        .eq('lesson_id', lessonId);
      expect(error).toBeNull();
    }
  });

  test('F04.6 the summary reaches the student by mail and on the lesson once it is sent', async ({
    page,
    loginAs,
  }) => {
    test.skip(!isMailpitSmtpConfigured(), MAILPIT_SMTP_REQUIRED);
    test.setTimeout(120_000);
    // A completed lesson with a saved draft: holds even if F04.5 failed and asks no AI model.
    const draft = `E2E draft ${RUN}`;
    const message = `Akord G brzmi już czysto ${RUN}`;
    const { error } = await adminClient()
      .from('lessons')
      .update({ status: 'COMPLETED', summary: draft, summary_sent_at: null })
      .eq('id', lessonId);
    expect(error).toBeNull();

    // Until it is sent the message is the teacher's draft.
    await loginAs('student');
    await page.goto(`/dashboard/lessons/${lessonId}`);
    const main = page.locator('main');
    await expect(main.getByText(SEEDED_SONG).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(draft)).toHaveCount(0);

    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${lessonId}`);
    const card = page.getByTestId('lesson-summary-card').filter({ visible: true }).first();
    const field = card.getByRole('textbox');
    await expect(field).toHaveValue(draft, { timeout: 15_000 });
    // "Save" wakes up only when React has the new text; typing before hydration is lost.
    await expect(async () => {
      await field.fill(`${message} …`);
      await field.fill(message);
      await expect(card.getByRole('button', { name: 'Save', exact: true })).toBeEnabled({
        timeout: 2_000,
      });
    }).toPass({ timeout: 20_000 });
    const since = Date.now();
    await card.getByRole('button', { name: 'Send to student' }).click();
    await expect(card.getByRole('button', { name: 'Send again' })).toBeVisible({ timeout: 30_000 });

    // The student shares the inbox with the other flows, so match this lesson's title.
    const mail = await waitForEmail(studentEmail(), 30_000, since - 2_000, LESSON);
    expect((await fetchMessageBody(mail.ID)).html).toContain(message);

    await loginAs('student');
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await expect(main.getByText(message).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
