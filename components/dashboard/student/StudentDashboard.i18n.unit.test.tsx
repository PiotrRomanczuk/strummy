/**
 * Student dashboard polish (issue #1180): proper plurals, a Polish week strip
 * and a practice read-out that does not divide by a zero target.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';
import { IntlMessageFormat } from 'intl-messageformat';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { StudentPracticeSet } from './StudentDashboard.PracticeSet';
import { StudentProgressCard } from './StudentDashboard.Progress';
import { StudentWeekStrip } from './StudentDashboard.WeekStrip';
import { weekStrip } from './student-home.helpers';

const NOW = new Date(2026, 6, 20, 9, 30, 0);

const format = (messages: typeof enMessages, locale: string, key: string, values: object) =>
  new IntlMessageFormat((messages.StudentHome as Record<string, string>)[key], locale).format(
    values
  );

describe('streak pluralisation', () => {
  it('writes "1 day" in the singular in English', async () => {
    await renderServerTree(<StudentProgressCard streak={1} featured={[]} unlocked={0} total={8} />);
    expect(screen.getByText('day')).toBeInTheDocument();
  });

  it('uses the plural for zero and many', async () => {
    await renderServerTree(<StudentProgressCard streak={3} featured={[]} unlocked={0} total={8} />);
    expect(screen.getByText('days')).toBeInTheDocument();
  });

  it.each([
    [1, 'dzień'],
    [2, 'dni'],
    [5, 'dni'],
  ])('Polish streak of %i reads "%s"', (count, word) => {
    expect(format(plMessages, 'pl', 'days', { count })).toBe(word);
  });

  it('inflects the distance to the next badge', () => {
    expect(format(enMessages, 'en', 'nextBadge', { remaining: 1 })).toBe('1 more day to your');
    expect(format(plMessages, 'pl', 'nextBadge', { remaining: 1 })).toBe(
      'Jeszcze 1 dzień do odznaki'
    );
  });
});

describe('week strip', () => {
  const renderWeek = (locale: 'en' | 'pl', messages: typeof enMessages) =>
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <StudentWeekStrip week={weekStrip([{ date: '2026-07-20', minutes: 15 }], NOW)} />
      </NextIntlClientProvider>
    );

  it('names the days and the count in Polish', () => {
    renderWeek('pl', plMessages as unknown as typeof enMessages);
    expect(screen.getByLabelText('poniedziałek: 15 min')).toBeInTheDocument();
    expect(screen.getByLabelText('niedziela: 0 min')).toBeInTheDocument();
    expect(screen.getByText('1 z 7 dni z ćwiczeniem')).toBeInTheDocument();
  });

  it('names the days and the count in English', () => {
    renderWeek('en', enMessages);
    expect(screen.getByLabelText('Monday: 15 min')).toBeInTheDocument();
    expect(screen.getByText('1 of 7 days practised')).toBeInTheDocument();
  });
});

describe('countdown wording', () => {
  it.each([
    [1, 'dzień'],
    [2, 'dni'],
    [5, 'dni'],
  ])('%i day(s) reads "%s" in Polish', (days, word) => {
    expect(format(plMessages, 'pl', 'countdownDays', { days, hours: 4 })).toBe(
      `${days} ${word} 4 h`
    );
  });

  it('writes the last hours without English abbreviations in Polish', () => {
    expect(format(plMessages, 'pl', 'countdownHours', { hours: 2, minutes: 14 })).toBe(
      '2 h 14 min'
    );
  });
});

describe('today read-out without a target', () => {
  const noGoalItem = {
    assignmentId: 'a-1',
    songId: null,
    title: 'Warm-up',
    sub: null,
    musicalKey: null,
    minutes: 0,
    isSong: false,
    isDoneToday: false,
  };

  it('shows plain minutes instead of "20/0 min"', async () => {
    await renderServerTree(
      <StudentPracticeSet items={[noGoalItem]} minutesToday={20} lesson={null} />
    );
    expect(screen.getByText('20 min')).toBeInTheDocument();
    expect(screen.queryByText('20/0 min')).not.toBeInTheDocument();
  });
});
