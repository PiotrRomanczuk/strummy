/**
 * @jest-environment node
 *
 * The API request collection (bruno/strummy) against the app's route tree. The
 * collection itself only asks for an answer below 500, and a 404 is below 500:
 * a request for a route that is gone, or with a placeholder nobody fills in,
 * passes there. It fails here. Static: reads files only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
const COLLECTION = join(REPO, 'bruno/strummy');

/** Requests that do not go to a route of this app, each with the reason. */
const NOT_A_ROUTE: Readonly<Record<string, string>> = {
  '_auth/sign-in-admin.bru': 'signs in at the auth server, not at the app',
};

const filesUnder = (root: string, wanted: (path: string) => boolean) =>
  (readdirSync(root, { recursive: true }) as string[]).filter(wanted).sort();
const all = (text: string, pattern: RegExp) => Array.from(text.matchAll(pattern), (m) => m[1]);

const requests = filesUnder(
  COLLECTION,
  (path) => path.endsWith('.bru') && path !== 'collection.bru' && !path.startsWith('environments')
).map((file) => {
  const text = readFileSync(join(COLLECTION, file), 'utf8');
  const [, method = '', url = ''] =
    /^(get|post|put|patch|delete) \{\n\s*url: (\S+)$/m.exec(text) ?? [];
  return { file, text, method: method.toUpperCase(), url };
});

/** `app/api/song/[id]/route.ts` with GET → `GET /api/song/[]`. */
const routes = new Set(
  filesUnder(join(REPO, 'app'), (path) => /(^|\/)route\.ts$/.test(path)).flatMap((file) => {
    const source = readFileSync(join(REPO, 'app', file), 'utf8');
    const path = dirname(file).replace(/\[[^\]]+\]/g, '[]');
    return all(
      source,
      /^export (?:async function|function|const) (GET|POST|PUT|PATCH|DELETE)\b/gm
    ).map((method) => `${method} /${path}`);
  })
);

/** Only a placeholder fills a `[param]`: a written-out segment needs a folder of that name. */
const routeOf = ({ method, url }: { method: string; url: string }) =>
  `${method} ${url
    .replace('{{baseUrl}}', '')
    .replace(/\?.*$/, '')
    .replace(/\{\{\w+\}\}/g, '[]')}`;

/**
 * What `run-bruno.sh <env>` gives a request: the environment's values, the runner's own, other
 * requests'. A name under `vars:secret` has no value there: only the runner can bring one.
 */
function definedVariables(name: string) {
  const environment = readFileSync(join(COLLECTION, 'environments', name), 'utf8');
  const [, values = ''] = /^vars \{\n([\s\S]*?)^\}/m.exec(environment) ?? [];
  const runner = readFileSync(join(REPO, 'scripts/ci/run-bruno.sh'), 'utf8');
  return new Set([
    ...all(values, /^ {2}(\w+):/gm),
    ...all(runner, /--env-var "(\w+)=/g),
    ...all(runner, /^for v in (.+); do$/gm).flatMap((names) => names.split(' ')),
    ...requests.flatMap(({ text }) => all(text, /bru\.setVar\('(\w+)'/g)),
  ]);
}

/** `<file>: <variable>` for each placeholder that a run with this environment leaves as it is. */
function unfilled(environment: string) {
  const defined = definedVariables(environment);
  return requests.flatMap(({ file, text }) =>
    all(text, /\{\{(\w+)\}\}/g)
      .filter((name) => !defined.has(name))
      .map((name) => `${file}: ${name}`)
  );
}

describe('the API request collection', () => {
  it('asks for routes the app has, with a method they answer', () => {
    const wrong = requests
      .filter((request) => !(request.file in NOT_A_ROUTE) && !routes.has(routeOf(request)))
      .map((request) => `${request.file}: ${routeOf(request)}`);
    expect(wrong).toEqual([]);
  });

  it('uses only variables that the local environment, the runner or another request fills in', () => {
    expect(unfilled('local.bru')).toEqual([]);
  });

  // The sample ids are rows of a local stack. Elsewhere no id is known to exist, so a request
  // that needs one goes out with its placeholder; nothing else may.
  it.each(['preview.bru', 'production.bru', 'production-readonly.bru'])(
    'leaves nothing but the sample ids open in %s',
    (environment) => {
      expect(unfilled(environment).filter((use) => !/: sample_\w+_id$/.test(use))).toEqual([]);
    }
  );

  // `run-bruno.sh --get-only` picks the read-only requests by this name.
  it('names each file after its method', () => {
    const misnamed = requests.filter(
      ({ file, method }) =>
        !(file in NOT_A_ROUTE) && !file.split('/').pop()?.startsWith(`${method.toLowerCase()}-`)
    );
    expect(misnamed.map(({ file, method }) => `${file}: ${method}`)).toEqual([]);
  });

  it('takes its sample song from the seed', () => {
    const environment = readFileSync(join(COLLECTION, 'environments/local.bru'), 'utf8');
    const [song] = all(environment, /^ {2}sample_song_id: (\S+)$/gm);
    const seeded = all(
      readFileSync(join(REPO, 'supabase/seed.sql'), 'utf8'),
      /^([0-9a-f-]{36})\t/gm
    );
    expect(seeded).toContain(song);
  });
});
