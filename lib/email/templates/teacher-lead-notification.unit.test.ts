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

describe('teacher lead notification — what the form no longer asks', () => {
  it('has no teaching context row for a lead without one', () => {
    expect(generateTeacherLeadNotificationHtml(LEAD)).not.toContain('Gdzie uczy');
  });

  it('keeps the teaching context another caller sent', () => {
    const html = generateTeacherLeadNotificationHtml({ ...LEAD, teachingContext: 'school' });

    expect(html).toContain('Gdzie uczy');
    expect(html).toContain('W szkole muzycznej');
  });

  it.each([true, false])('opens with one neutral sentence (wantsContact %s)', (wantsContact) => {
    const html = generateTeacherLeadNotificationHtml({ ...LEAD, wantsContact });

    expect(html).toContain('Nauczyciel zostawił kontakt na stronie dla nauczycieli.');
    expect(html).not.toMatch(/demo|zgod/i);
  });

  it('says so when a lead asked for no contact', () => {
    const html = generateTeacherLeadNotificationHtml({ ...LEAD, wantsContact: false });

    expect(html).toContain('Prośba o kontakt');
    expect(generateTeacherLeadNotificationHtml(LEAD)).not.toContain('Prośba o kontakt');
  });

  it('shows no consent badge', () => {
    const html = generateTeacherLeadNotificationHtml(LEAD);

    expect(html).not.toContain('Zgoda na kontakt');
    expect(html).not.toContain('Bez zgody na kontakt');
  });
});
