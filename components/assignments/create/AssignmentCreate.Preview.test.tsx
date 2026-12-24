/**
 * The due date in the assignment form's preview is a calendar day: whatever
 * the teacher picks is what the preview says.
 *
 * next-intl formats in the server's time zone (UTC on Vercel), while the
 * browser of a teacher in Poland is one or two hours ahead. A date built from
 * the browser's midnight was therefore shown as the day before.
 */
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';

import { AssignmentCreatePreview } from './AssignmentCreate.Preview';

const renderPreview = (dueDate: string, timeZone = 'Europe/Warsaw') =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages} timeZone={timeZone}>
      <AssignmentCreatePreview
        students={[]}
        title="Zadanie"
        dueDate={dueDate}
        dailyTargetMinutes={null}
        stepCount={0}
        chordCount={0}
        submissionType="self_report"
      />
    </NextIntlClientProvider>
  );

const DAYS = [
  ['an ordinary day', '2026-07-15', '15 lipca 2026'],
  ['the last day of a year', '2026-12-31', '31 grudnia 2026'],
  ['the first day of a year', '2027-01-01', '1 stycznia 2027'],
  ['a leap day', '2028-02-29', '29 lutego 2028'],
  ['the day the clocks go forward', '2026-03-29', '29 marca 2026'],
  ['the day the clocks go back', '2026-10-25', '25 października 2026'],
] as const;

// Both sides of the runner's own zone, so the test can fail wherever it runs.
describe.each(['UTC', 'Europe/Warsaw', 'America/New_York', 'Pacific/Auckland'])(
  'due date in the preview, formatted in %s',
  (timeZone) => {
    it.each(DAYS)('shows %s as picked', (_what, picked, shown) => {
      renderPreview(picked, timeZone);
      expect(screen.getByText(shown)).toBeInTheDocument();
    });
  }
);

it.each([
  ['no date is picked', ''],
  ['the date is not a real one', '2026-13-45'],
])('says there is no due date when %s', (_when, dueDate) => {
  renderPreview(dueDate);
  expect(screen.getByText(plMessages.Assignments.previewNoDueDate)).toBeInTheDocument();
});
