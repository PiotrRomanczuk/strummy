import {
  generateBaseEmailHtml,
  createCardSection,
  createDetailRow,
  createStatusBadge,
  createDivider,
  createGreeting,
  createSectionHeading,
  createSubsectionHeading,
  createParagraph,
  createKicker,
  createStatRow,
  createListBox,
  createCodeBlock,
  createCertificateCard,
  createCtaButton,
  TONES,
} from './base-template';

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

/** What a reader of the mail sees, as opposed to its HTML source. */
const textOf = (html: string) => parse(html).body.textContent ?? '';

describe('base-template (v2 editorial letterpress)', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV };
    process.env.NEXT_PUBLIC_APP_URL = 'https://example.com';
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  describe('generateBaseEmailHtml', () => {
    it('should generate a complete email with all sections', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test Email',
        preheader: 'This is a test email',
        bodyContent: '<p>Hello World</p>',
        footerNote: 'Keep practicing!',
        ctaButton: {
          text: 'View Lesson',
          url: 'https://example.com/lessons/123',
        },
      });

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Test Email');
      expect(html).toContain('This is a test email');
      expect(html).toContain('Hello World');
      expect(html).toContain('Keep practicing!');
      expect(html).toContain('View Lesson');
      expect(html).toContain('https://example.com/lessons/123');
      expect(html).toContain('Strummy');
      expect(html).toContain('Guitar Student Management');
    });

    it('should generate email without optional fields', () => {
      const html = generateBaseEmailHtml({
        subject: 'Simple Email',
        bodyContent: '<p>Simple content</p>',
      });

      expect(html).toContain('Simple Email');
      expect(html).toContain('Simple content');
      expect(html).toContain('Strummy');
      expect(html).not.toContain('Keep practicing!');
      expect(html).not.toContain('View Lesson');
    });

    it('should link to the notification settings', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test',
        bodyContent: '<p>Test</p>',
      });

      expect(html).toContain('Notification Settings');
      expect(html).toContain('/dashboard/settings/notifications"');
    });

    it('should include dark mode CSS', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test',
        bodyContent: '<p>Test</p>',
      });

      expect(html).toContain('@media (prefers-color-scheme: dark)');
      expect(html).toContain('meta name="color-scheme"');
    });

    it('should include mobile responsive CSS', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test',
        bodyContent: '<p>Test</p>',
      });

      expect(html).toContain('@media only screen and (max-width: 620px)');
    });

    it('should include current year in copyright', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test',
        bodyContent: '<p>Test</p>',
      });

      const currentYear = new Date().getFullYear();
      expect(html).toContain(`${currentYear} Strummy`);
    });

    it('gives the top rule and the button of an urgent mail their own accent', () => {
      const ctaButton = { text: 'Resolve', url: 'https://example.com' };
      const mail = (tone?: 'urgent') =>
        generateBaseEmailHtml({ subject: 'Test', bodyContent: '<p>Test</p>', tone, ctaButton });
      const topRule = (tone: 'default' | 'urgent') => `background-color: ${TONES[tone].rule};`;

      expect(TONES.urgent.rule).not.toBe(TONES.default.rule);
      expect(mail('urgent')).toContain(topRule('urgent'));
      expect(mail('urgent')).toContain(createCtaButton(ctaButton.text, ctaButton.url, 'urgent'));
      expect(mail()).toContain(topRule('default'));
      expect(mail()).toContain(createCtaButton(ctaButton.text, ctaButton.url));
    });

    it('should include dark mode badge overrides', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test',
        bodyContent: '<p>Test</p>',
      });

      expect(html).toContain('.badge-success');
      expect(html).toContain('.badge-warning');
      expect(html).toContain('.badge-info');
      expect(html).toContain('.badge-urgent');
      expect(html).toContain('.badge-default');
    });
  });

  describe('createCardSection', () => {
    it('wraps the markup in a card that dark mode can restyle', () => {
      const card = parse(createCardSection('<p>Card content</p>')).querySelector('.card');

      expect(card?.querySelector('p')?.textContent).toBe('Card content');
    });
  });

  describe('createDetailRow', () => {
    it('should create a label-value pair', () => {
      const cells = parse(createDetailRow('Date', 'February 10, 2026')).querySelectorAll('td');

      expect([...cells].map((cell) => cell.textContent)).toEqual(['Date', 'February 10, 2026']);
    });
  });

  describe('createStatusBadge', () => {
    it.each(['success', 'warning', 'info', 'urgent', 'default'] as const)(
      'shows the text of a %s badge under the class dark mode overrides',
      (status) => {
        const badge = parse(createStatusBadge('Completed', status)).querySelector(
          `.badge-${status}`
        );

        expect(badge?.textContent?.trim()).toBe('Completed');
      }
    );

    it('uses the default badge when no status is given', () => {
      expect(createStatusBadge('Unknown')).toBe(createStatusBadge('Unknown', 'default'));
    });

    it('gives every status its own look', () => {
      const looks = (['success', 'warning', 'info', 'urgent', 'default'] as const).map((status) =>
        parse(createStatusBadge('Same', status)).querySelector('span')?.getAttribute('style')
      );

      expect(new Set(looks).size).toBe(looks.length);
    });
  });

  describe('createDivider', () => {
    it('should create a hairline divider', () => {
      expect(parse(createDivider()).querySelector('hr.hairline')).not.toBeNull();
    });
  });

  describe('createGreeting', () => {
    it('should create a "Dear" greeting with name', () => {
      const paragraph = parse(createGreeting('John')).querySelector('p');

      expect(paragraph?.textContent?.trim()).toBe('Dear John,');
    });
  });

  describe('headings and paragraphs', () => {
    it.each([
      ['createSectionHeading', 'h2', createSectionHeading],
      ['createSubsectionHeading', 'h3', createSubsectionHeading],
      ['createParagraph', 'p', createParagraph],
    ])('%s puts its text in the %s element', (_name, tag, create) => {
      const element = parse(create('Lesson Details')).querySelector(tag);

      expect(element?.textContent?.trim()).toBe('Lesson Details');
    });
  });

  describe('createKicker', () => {
    it('shows its text as a kicker', () => {
      const kicker = parse(createKicker('Lessons')).querySelector('.kicker');

      expect(kicker?.textContent?.trim()).toBe('Lessons');
    });

    it('marks an urgent kicker so that it stays urgent in dark mode', () => {
      const kicker = parse(createKicker('System Alert', 'urgent')).querySelector('.kicker-urgent');

      expect(kicker?.textContent?.trim()).toBe('System Alert');
    });

    // A mail client without dark mode has only the inline style.
    it('gives an urgent kicker its own look', () => {
      const style = (tone?: 'urgent') =>
        parse(createKicker('Lessons', tone)).querySelector('p')?.getAttribute('style');

      expect(style('urgent')).not.toBe(style());
    });
  });

  describe('createStatRow', () => {
    it('should render two stat tiles side by side', () => {
      const row = createStatRow(
        { value: 14, label: 'Lessons completed' },
        { value: 2, label: 'New students' }
      );

      expect(textOf(row).replace(/\s+/g, ' ').trim()).toBe('14 Lessons completed 2 New students');
    });
  });

  describe('createListBox', () => {
    it('should render a titled list with count and rows', () => {
      const box = createListBox(
        'Songs mastered',
        2,
        [
          { text: 'Emma mastered "Blackbird"', subtext: 'August 1, 2026' },
          { text: 'Leo mastered "Wonderwall"' },
        ],
        'success'
      );

      expect(textOf(box)).toMatch(/Songs mastered\s*·\s*2/);
      expect(textOf(box)).toContain('Emma mastered "Blackbird"');
      expect(textOf(box)).toContain('August 1, 2026');
      expect(textOf(box)).toContain('Leo mastered "Wonderwall"');
    });

    it('gives the title of every tone its own look', () => {
      const looks = (['success', 'warning', 'urgent', 'default'] as const).map((tone) =>
        parse(createListBox('Songs', 0, [], tone))
          .querySelector('p')
          ?.getAttribute('style')
      );

      expect(new Set(looks).size).toBe(looks.length);
    });
  });

  describe('createCodeBlock', () => {
    it('shows an error message as written, angle brackets included', () => {
      const block = createCodeBlock('Error: <unknown> broke', 'urgent');

      expect(textOf(block)).toContain('Error: <unknown> broke');
    });

    it('marks an urgent block differently from a default one', () => {
      const style = (tone: 'urgent' | 'default') =>
        parse(createCodeBlock('Error', tone)).querySelector('div')?.getAttribute('style');

      expect(style('urgent')).not.toBe(style('default'));
    });
  });

  describe('createCertificateCard', () => {
    it('should render a framed achievement card', () => {
      const card = createCertificateCard({
        kicker: 'Song Mastered',
        title: 'Blackbird',
        subtitle: 'by The Beatles',
        dateLabel: 'Mastered on August 1, 2026',
        badgeText: 'No. 12 in your repertoire',
      });

      expect(textOf(card)).toContain('Song Mastered');
      expect(textOf(card)).toContain('Blackbird');
      expect(textOf(card)).toContain('by The Beatles');
      expect(textOf(card)).toContain('Mastered on August 1, 2026');
      expect(textOf(card)).toContain('No. 12 in your repertoire');
    });
  });

  describe('createCtaButton', () => {
    it('renders a link with its text and address', () => {
      const button = createCtaButton('View Dashboard', 'https://example.com/dashboard');
      const link = parse(button).querySelector('a');

      expect(link?.textContent).toBe('View Dashboard');
      expect(link?.getAttribute('href')).toBe('https://example.com/dashboard');
    });

    it('gives an urgent button its own colour', () => {
      const style = (tone?: 'urgent') =>
        parse(createCtaButton('Resolve', 'https://example.com', tone))
          .querySelector('a')
          ?.getAttribute('style');

      expect(style('urgent')).toContain(TONES.urgent.btn);
      expect(style('urgent')).not.toBe(style());
    });
  });

  describe('composed email', () => {
    it('should assemble a full email from the building blocks without throwing', () => {
      const html = generateBaseEmailHtml({
        subject: 'Test Notification',
        preheader: 'You have a new notification',
        bodyContent: `
          ${createKicker('Lessons')}
          ${createSectionHeading('Important Update')}
          ${createGreeting('John Student')}
          ${createParagraph('This is an important notification about your account.')}
          ${createCardSection(
            createDetailRow('Date', 'February 10, 2026') +
              createDetailRow('Status', createStatusBadge('Active', 'success'))
          )}
        `,
        footerNote: 'Thank you for using Strummy!',
        ctaButton: {
          text: 'View Details',
          url: 'https://example.com/dashboard',
        },
      });

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('</html>');
      expect(html).toContain('Important Update');
      expect(html).toContain('Dear John Student,');
      expect(html).toContain('February 10, 2026');
      expect(html).toContain('Thank you for using Strummy!');
      expect(html).toContain('View Details');
    });
  });
});
