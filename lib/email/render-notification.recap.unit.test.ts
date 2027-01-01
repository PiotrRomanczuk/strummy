/**
 * What the recap mail says, in the reader's language: the teacher's own message
 * (`lib/services/lesson-summary.ts`) and the recap queued when a lesson is
 * completed (trigger `tr_notify_lesson_completed`). Both reach the template
 * through `renderNotificationHtml`, with the stage codes and gaps the database has.
 */
import { SongStatusEnum } from '@/schemas/LessonSchema';
import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';

import { renderNotificationHtml } from './render-notification';

const READER = { full_name: 'Żaneta Łęcka', email: 'zaneta@example.com' };
const APP_URL = 'https://app.example.com';

type Data = Record<string, unknown>;
const MESSAGE: Data = {
  lessonDate: '20 maja',
  lessonTitle: 'Zmiany akordów',
  summary: 'Cześć Żaneta,\nzwrotka idzie coraz równiej.',
  lessonId: 'lesson-1',
};
const song = (values: Data = {}) => ({
  title: 'Etiuda',
  artist: 'Sor',
  status: 'started',
  ...values,
});
const recapWith = (...songs: Data[]): Data => ({
  studentName: 'Żaneta',
  lessonDate: '20 maja 2030',
  lessonTitle: 'Zmiany akordów',
  notes: '',
  songs,
});

const render = (data: Data, locale: 'pl' | 'en' = 'pl') =>
  renderNotificationHtml('lesson_recap', data, READER, locale);
/** The text a reader sees, one line per element; the hidden inbox preview apart. */
const readable = (html: string) => {
  const preview = /<div style="display: none[^"]*">([^&]*)/.exec(html)?.[1] ?? '';
  const body = html
    .replace(
      /<head>[\s\S]*?<\/head>|<style[\s\S]*?<\/style>|<div style="display: none[\s\S]*?<\/div>/g,
      ''
    )
    .replace(/<[^>]+>/g, '\n');
  return {
    preview,
    lines: body
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  };
};
const buttons = (html: string) =>
  [...html.matchAll(/<a href="([^"]+)"[^>]*class="btn-a">([^<]+)</g)].map(([, url, text]) => ({
    url,
    text,
  }));

describe('lesson recap mail', () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, NEXT_PUBLIC_APP_URL: APP_URL };
  });
  afterAll(() => {
    process.env = env;
  });

  it('names the topic of a lesson with a title', () => {
    const { lines } = readable(render(MESSAGE));
    expect(lines).toEqual(expect.arrayContaining(['Temat', 'Zmiany akordów']));
  });

  it.each([null, undefined, ''])('leaves the topic out when the title is %p', (lessonTitle) => {
    const { lines, preview } = readable(render({ ...MESSAGE, lessonTitle }));
    expect(lines).not.toContain('Temat');
    expect(`${preview} ${lines.join(' ')}`).not.toMatch(/recent lesson|null|undefined/i);
  });

  it.each([
    ['pl', 'Podsumowanie lekcji z 20 maja — Zmiany akordów'],
    ['en', 'Your lesson recap for 20 maja — Zmiany akordów'],
  ] as const)('previews in the inbox in the language of the mail (%s)', (locale, preview) => {
    expect(readable(render(MESSAGE, locale)).preview).toBe(preview);
  });

  describe('the songs of the lesson', () => {
    const appLabels = (songs: typeof enMessages.Songs) => ({
      to_learn: songs.stageToLearn,
      started: songs.stageStarted,
      remembered: songs.stageRemembered,
      with_author: songs.stagePlayAlong,
      mastered: songs.stageMastered,
    });

    it.each(SongStatusEnum.options)('call the stage "%s" what the app calls it', (status) => {
      const pl = readable(render(recapWith(song({ status })), 'pl')).lines;
      const en = readable(render(recapWith(song({ status })), 'en')).lines;
      expect(pl).toContain(appLabels(plMessages.Songs as never)[status]);
      expect(en).toContain(appLabels(enMessages.Songs)[status]);
      expect([...pl, ...en]).not.toContain(status);
    });

    it('name the slow tempo, a stage only a lesson has', () => {
      expect(readable(render(recapWith(song({ status: 'slow_tempo' })))).lines).toContain(
        'Wolne tempo'
      );
    });

    it('show a stage the mail does not know as it is stored', () => {
      expect(readable(render(recapWith(song({ status: 'Ćwiczony' })))).lines).toContain('Ćwiczony');
    });

    it.each([null, undefined, ''])('say nothing about an author that is %p', (artist) => {
      const { lines } = readable(render(recapWith(song({ artist }))));
      expect(lines.slice(lines.indexOf('Etiuda'), lines.indexOf('Etiuda') + 2)).toEqual([
        'Etiuda',
        'Rozpoczęty',
      ]);
    });

    it.each([[[]], [undefined]])('are left out when there are none (%j)', (songs) => {
      const { lines } = readable(render({ ...recapWith(), songs }));
      expect(lines).not.toContain('Utwory ćwiczone na lekcji');
    });
  });

  it('opens the lesson for the student and the family dashboard for the parent', () => {
    expect(buttons(render(MESSAGE))).toEqual([
      { url: `${APP_URL}/dashboard/lessons/lesson-1`, text: 'Otwórz lekcję' },
    ]);
    // A parent has no lesson pages: the lesson link would answer "no such lesson".
    expect(buttons(render({ ...MESSAGE, guardianFor: 'Żaneta' }))).toEqual([
      { url: `${APP_URL}/dashboard`, text: 'Przejdź do panelu' },
    ]);
  });
});
