/**
 * Names, titles and notes in a mail are shown as they were written, whatever
 * characters they hold. Looped over every notification type and every template
 * file, so a new template is either covered here or named as missing.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import type { DailyBriefingStats } from '@/lib/services/song-analytics';
import { getNotificationSubject } from '@/lib/services/notification-helpers';
import { NOTIFICATION_TYPE_INFO, type NotificationType } from '@/types/notifications';

import { renderNotificationHtml } from './render-notification';
import { generateAdminSongReportHtml } from './templates/admin-song-report';
import { generateTeacherLeadNotificationHtml } from './templates/teacher-lead-notification';
import { generateWeeklyInsightsHtml } from './templates/weekly-insights';

const APP = 'https://strummy.example';
const TYPES = Object.keys(NOTIFICATION_TYPE_INFO) as NotificationType[];

/** Everything that means something in HTML, and a line break. */
const MARKUP =
  '</td></title></div><a href="https://example.org/x">click</a><script>x()</script>' +
  `<img src="x" onerror="x()"> & "double" 'single'\r\nsecond line`;
const ORDINARY = `Żaneta "Żaba" O'Connor & Synowie`;

type Values = { text: string; link?: string };

/** An object in which every field holds the text; a field named …Link holds the address. */
const anyField = ({ text, link = `${APP}/there` }: Values, own: Record<string, unknown> = {}) =>
  new Proxy(own, {
    get: (_own, name) => {
      if (typeof name !== 'string') return undefined;
      if (name in own) return own[name];
      return name.endsWith('Link') ? link : text;
    },
    // The template for a type without its own lists whatever the data holds.
    ownKeys: () => ['note'],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  }) as Record<string, unknown>;

/** Template data for any type. A list field missing here makes its template throw. */
const dataOf = (values: Values, own: Record<string, unknown> = {}) =>
  anyField(values, {
    highlights: [values.text],
    songs: [anyField(values)],
    upcomingLessons: [anyField(values)],
    recentAchievements: [anyField(values)],
    ...own,
  });

/** The same mail with the optional parts that replace others, and without them. */
const PARTS = [{}, { summary: undefined, guardianFor: undefined }];

/** Mails sent outside the notification pipeline. */
const OTHER_MAILS: Record<string, (text: string) => string> = {
  generateAdminSongReportHtml: (text) => {
    const song = { id: text, title: text, author: text };
    const share = { chords: 1, youtube: 1, ultimateGuitar: 1, galleryImages: 1 };
    const stats = {
      songs: {
        totalSongs: 1,
        coverage: share,
        counts: { withChords: 0, withYoutube: 0, withUltimateGuitar: 0, withGalleryImages: 0 },
        missing: { chords: [song], youtube: [song], ultimateGuitar: [song] },
      },
      students: { total: 1, newThisWeek: 0 },
      lessons: { today: 0, upcoming: 0 },
    };
    return generateAdminSongReportHtml(stats as unknown as DailyBriefingStats);
  },
  generateTeacherLeadNotificationHtml: (text) =>
    generateTeacherLeadNotificationHtml({
      fullName: text,
      email: 'anna@example.com',
      phone: text,
      preferredTime: text,
      teachingContext: text,
      studentCount: text,
      biggestPain: text,
      wantsContact: true,
      source: text,
      locale: text,
      leadId: text,
    }),
  generateWeeklyInsightsHtml: (text) =>
    generateWeeklyInsightsHtml({
      teacherName: text,
      dateRange: { start: '2026-12-01', end: '2026-12-07' },
      lessonsCompleted: 1,
      lessonsCancelled: 0,
      newStudents: [{ name: text, email: text }],
      songsMastered: [{ studentName: text, songTitle: text, masteredAt: '2026-12-02' }],
      atRiskStudents: [{ name: text, healthScore: 1, overdueAssignments: 1 }],
      overdueAssignments: [{ studentName: text, assignmentTitle: text, dueDate: '2026-12-02' }],
    } as Parameters<typeof generateWeeklyInsightsHtml>[0]),
};

const oneSpace = (text: string) => text.replace(/\s+/g, ' ');

/** What a mail app makes of the HTML: tags with their attributes, addresses, readable text. */
function read(html: string) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  return {
    tags: [...page.querySelectorAll('*')].map((tag) =>
      [tag.tagName, ...tag.getAttributeNames().sort()].join(' ')
    ),
    links: [...page.querySelectorAll('a')].map((link) => link.href),
    title: page.title,
    text: oneSpace(page.body.textContent ?? ''),
  };
}

const mails: [string, (values: Values) => string][] = [
  ...TYPES.flatMap((type) =>
    PARTS.map((parts, i): [string, (values: Values) => string] => [
      `${type}${i ? ' (short form)' : ''}`,
      (values) =>
        renderNotificationHtml(type, dataOf(values, parts), {
          full_name: values.text,
          email: 'zofia@example.com',
        }),
    ])
  ),
  ...Object.entries(OTHER_MAILS).map(([name, render]): [string, (values: Values) => string] => [
    name,
    ({ text }) => render(text),
  ]),
];

describe('values in mails', () => {
  const previousUrl = process.env.NEXT_PUBLIC_APP_URL;
  beforeAll(() => {
    process.env.NEXT_PUBLIC_APP_URL = APP;
  });
  afterAll(() => {
    process.env.NEXT_PUBLIC_APP_URL = previousUrl;
  });

  it.each(mails)('%s shows any text as written', (_name, render) => {
    const plain = read(render({ text: 'Zofia' }));
    const marked = read(render({ text: MARKUP }));

    // The same tags with the same attributes: the text has become none of them.
    expect(marked.tags).toEqual(plain.tags);
    expect(
      marked.links.filter((link) => !/^(https:\/\/strummy\.example\/|mailto:anna@)/.test(link))
    ).toEqual([]);
    expect(marked.text).toContain(oneSpace(MARKUP));
  });

  it.each(mails)('%s reads naturally with an ordinary name', (_name, render) => {
    const { text, title } = read(render({ text: ORDINARY }));

    expect(text).toContain(ORDINARY);
    expect(`${title} ${text}`).not.toMatch(/&(amp|lt|gt|quot|middot|ndash|mdash|[lr]dquo|#39);/);
  });

  it.each(TYPES)('%s links to web addresses only', (type) => {
    const linksOf = (link: string) =>
      read(
        renderNotificationHtml(type, dataOf({ text: 'Zofia', link }), {
          full_name: 'Zofia',
          email: 'zofia@example.com',
        })
      ).links;

    expect(linksOf('javascript:x()').filter((link) => !link.startsWith(`${APP}/`))).toEqual([]);
    const address = `${APP}/a?b="c"&d=<e>`;
    const kept = linksOf(address).filter((link) => link.startsWith(`${APP}/a`));
    expect(kept).toEqual(kept.map(() => new URL(address).href));
  });

  it.each(TYPES)('%s has a subject of one line, as written', (type) => {
    const subject = getNotificationSubject(type, dataOf({ text: MARKUP }));

    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject).not.toMatch(/&(amp|lt|gt|quot|#39);/);
  });

  it('knows every template file', () => {
    const directory = join(__dirname, 'templates');
    // The renderer, and the part of it that writes the mails about a changed lesson.
    const pipeline = ['render-notification.ts', 'templates/lesson-change.ts']
      .map((file) => readFileSync(join(__dirname, file), 'utf8'))
      .join('\n');
    const templates = readdirSync(directory)
      .filter((file) => file.endsWith('.ts') && !file.includes('.test.'))
      .flatMap((file) => Object.keys(jest.requireActual(join(directory, file))))
      .filter((name) => /^generate\w+Html$/.test(name) && name !== 'generateBaseEmailHtml');

    expect(templates.length).toBeGreaterThan(20);
    expect(
      templates.filter((name) => !pipeline.includes(`${name}(`) && !(name in OTHER_MAILS))
    ).toEqual([]);
  });
});
