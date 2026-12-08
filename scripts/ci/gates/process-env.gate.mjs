// Gate: files that read process.env outside the configuration modules. Reading
// env in the middle of business code means a missing or malformed value shows
// up at first use instead of at start; the number of such files only goes down.
// NODE_ENV-only reads count too (kept simple on purpose).
import { readText, trackedFiles } from './lib.mjs';

const SCANNED = /^(app|components|lib|hooks)\/.+\.tsx?$/;
const EXCLUDED = /(\.(test|spec)\.tsx?$)|(^|\/)__tests__\/|(^|\/)__mocks__\/|^lib\/testing\//;
const ENV_READ = /process\s*\.\s*env\s*(\.|\[)/;

// Real configuration / env modules. A path ending in "/" is a prefix.
export const ALLOW_LIST = [
  ['lib/env.ts', 'validateEnv(): required and production-only variables, called at start'],
  ['lib/config/', 'app configuration modules (getAppConfig, feature flags)'],
  ['lib/supabase/config.ts', 'resolves local vs remote Supabase URL and keys'],
  ['lib/database/connection.ts', 'database connection layer: environment detection and config'],
  ['lib/private-data/config.ts', 'PRIVATE_DATA_DIR switch of the local-only Lab'],
];

const isAllowed = (file) =>
  ALLOW_LIST.some(([entry]) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry));

/** Cheap: drops block comments and `//` comments (not the `//` of a URL). */
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const gate = {
  id: 'process-env',
  title: 'Files reading process.env outside the config modules',
  why: 'Read configuration through the config modules (lib/env.ts, lib/config, lib/supabase/config.ts) so a missing or invalid value fails at start, not at first use. NODE_ENV-only reads count too.',
  collect(repoRoot) {
    return trackedFiles(repoRoot)
      .filter((file) => SCANNED.test(file) && !EXCLUDED.test(file) && !isAllowed(file))
      .filter((file) => ENV_READ.test(stripComments(readText(repoRoot, file))))
      .sort();
  },
};

export default gate;
