import { createGuardianNotice, escapeHtml } from './guardian-notice';

describe('escapeHtml — edge cases', () => {
  it.each([
    ['&', '&amp;'],
    ['<', '&lt;'],
    ['>', '&gt;'],
    ['"', '&quot;'],
    ["'", '&#39;'],
    ['', ''],
    ['   ', '   '],
    ['Zażółć gęślą jaźń 🎸', 'Zażółć gęślą jaźń 🎸'],
  ])('escapes %j as %j', (input, expected) => {
    expect(escapeHtml(input)).toBe(expected);
  });

  it('escapes the ampersand first, so entities typed by a user are not turned into markup', () => {
    expect(escapeHtml('&lt;script&gt;')).toBe('&amp;lt;script&amp;gt;');
  });

  it('escapes every occurrence, not only the first', () => {
    expect(escapeHtml('<<>>""&&')).toBe('&lt;&lt;&gt;&gt;&quot;&quot;&amp;&amp;');
  });

  it('leaves PostgREST filter characters alone (not HTML)', () => {
    expect(escapeHtml('a,b(c).d*e%f')).toBe('a,b(c).d*e%f');
  });

  it('handles a 10 000 character string', () => {
    const long = '<'.repeat(10_000);
    expect(escapeHtml(long)).toBe('&lt;'.repeat(10_000));
  });
});

describe('createGuardianNotice — edge cases', () => {
  it('never lets markup in a child name through, in either language', () => {
    const name = '<img src=x onerror=alert(1)>"\'&';
    for (const locale of ['en', 'pl'] as const) {
      const html = createGuardianNotice(name, locale);
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;');
    }
  });

  it('defaults to English when no locale is given', () => {
    expect(createGuardianNotice('Emma')).toContain('You receive it as their parent or guardian');
  });

  it('keeps Polish letters and emoji in a child name unchanged', () => {
    const html = createGuardianNotice('Zuzia Łęcka 🎵', 'pl');
    expect(html).toContain('<strong>Zuzia Łęcka 🎵</strong>');
  });

  it('still renders a notice for an empty name (empty strong tag, no throw)', () => {
    expect(createGuardianNotice('', 'en')).toContain('<strong></strong>');
  });

  it('keeps surrounding spaces of the name as given', () => {
    expect(createGuardianNotice('  Emma  ', 'en')).toContain('<strong>  Emma  </strong>');
  });

  it('renders a 10 000 character name without throwing', () => {
    const html = createGuardianNotice('A'.repeat(10_000), 'pl');
    expect(html).toContain('A'.repeat(10_000));
  });
});
