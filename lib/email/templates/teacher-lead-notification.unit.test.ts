import {
  generateTeacherLeadNotificationHtml,
  type TeacherLeadNotificationData,
} from './teacher-lead-notification';

const LEAD: TeacherLeadNotificationData = {
  fullName: 'Anna Testowa',
  email: 'anna@example.com',
  preferredTime: null,
  wantsContact: true,
  leadId: 'lead-1',
};

describe('teacher lead notification — preferred time', () => {
  it('shows the time the teacher asked for', () => {
    const html = generateTeacherLeadNotificationHtml({
      ...LEAD,
      preferredTime: 'wtorek po 18',
    });

    expect(html).toContain('Kiedy pasuje');
    expect(html).toContain('wtorek po 18');
  });

  it('has no row for a lead who gave no time', () => {
    expect(generateTeacherLeadNotificationHtml(LEAD)).not.toContain('Kiedy pasuje');
  });

  it('escapes what the teacher typed', () => {
    const html = generateTeacherLeadNotificationHtml({ ...LEAD, preferredTime: '<b>jutro</b>' });

    expect(html).toContain('&lt;b&gt;jutro&lt;/b&gt;');
    expect(html).not.toContain('<b>jutro</b>');
  });

  it('keeps the document title as it was', () => {
    const html = generateTeacherLeadNotificationHtml({ ...LEAD, preferredTime: 'sobota rano' });

    expect(html).toContain('<title>Nowy nauczyciel zainteresowany Strummy: Anna Testowa</title>');
  });
});
