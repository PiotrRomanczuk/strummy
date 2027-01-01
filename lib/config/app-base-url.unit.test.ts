import { appBaseUrl } from './app-base-url';

const NAMES = ['APP_URL', 'NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_SITE_URL'] as const;

describe('appBaseUrl', () => {
  const before = NAMES.map((name) => [name, process.env[name]] as const);
  const setUrls = (urls: Partial<Record<(typeof NAMES)[number], string>>) => {
    for (const name of NAMES) delete process.env[name];
    Object.assign(process.env, urls);
  };

  afterEach(() => {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it.each([
    [
      'the run-time address first',
      {
        APP_URL: 'https://app.example.com',
        NEXT_PUBLIC_APP_URL: 'https://built.example.com',
        NEXT_PUBLIC_SITE_URL: 'https://site.example.com',
      },
      'https://app.example.com',
    ],
    [
      'then the address the build was made for',
      {
        NEXT_PUBLIC_APP_URL: 'https://built.example.com',
        NEXT_PUBLIC_SITE_URL: 'https://site.example.com',
      },
      'https://built.example.com',
    ],
    [
      'then the site address',
      { NEXT_PUBLIC_SITE_URL: 'https://site.example.com' },
      'https://site.example.com',
    ],
    [
      'an empty variable as not set',
      { APP_URL: '', NEXT_PUBLIC_APP_URL: 'https://built.example.com' },
      'https://built.example.com',
    ],
    ['the development server when nothing is set', {}, 'http://localhost:3000'],
  ])('uses %s', (_what, urls, expected) => {
    setUrls(urls);
    expect(appBaseUrl()).toBe(expected);
  });

  // The callers add a path that starts with one.
  it.each(['https://app.example.com/', 'https://app.example.com//'])(
    'drops the slash at the end of %s',
    (url) => {
      setUrls({ APP_URL: url });
      expect(appBaseUrl()).toBe('https://app.example.com');
    }
  );
});
