import { keepLang } from './keep-lang';

describe('keepLang', () => {
  it('adds the requested language to a plain path', () => {
    expect(keepLang('/dashboard/songs', 'pl')).toBe('/dashboard/songs?lang=pl');
  });

  it('keeps the existing query and appends the language', () => {
    expect(keepLang('/dashboard/admin/repertoire-stats?view=quality&rule=no-key', 'en')).toBe(
      '/dashboard/admin/repertoire-stats?view=quality&rule=no-key&lang=en'
    );
  });

  it('takes the first value when the parameter is repeated', () => {
    expect(keepLang('/dashboard/songs', ['pl', 'en'])).toBe('/dashboard/songs?lang=pl');
  });

  it('ignores a missing or unsupported language', () => {
    expect(keepLang('/dashboard/songs', undefined)).toBe('/dashboard/songs');
    expect(keepLang('/dashboard/songs', 'xx')).toBe('/dashboard/songs');
    expect(keepLang('/dashboard/songs', '')).toBe('/dashboard/songs');
  });

  it('does not override a language already in the target', () => {
    expect(keepLang('/dashboard?lang=en', 'pl')).toBe('/dashboard?lang=en');
  });
});
