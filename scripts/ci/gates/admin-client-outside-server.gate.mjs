// Gate: files outside the server layers that import the admin client module. The
// admin client bypasses row-level security, so only lib/, app/api/, server actions
// and scripts/ may import it. A 'use client' file importing it is always counted.
import { directives, importsAdminClient, scannedSources } from './admin-client.mjs';

const SERVER_PATH = /^(lib\/|app\/api\/|app\/actions\/)|^app\/.*\/actions[^/]*\.tsx?$|^scripts\//;

const gate = {
  id: 'admin-client-outside-server',
  title: 'Files outside the server layers importing the admin client',
  why: 'The admin client stays on the server: import it only from lib/, app/api/, server actions (`use server`, app/**/actions*) and scripts/; call it there and hand the result to components.',
  collect(repoRoot) {
    const { sources, tracked } = scannedSources(repoRoot);
    return sources
      .filter(({ file, text }) => importsAdminClient(file, text, tracked))
      .filter(({ file, text }) => {
        const dirs = directives(text);
        if (dirs.includes('use client')) return true;
        return !SERVER_PATH.test(file) && !dirs.includes('use server');
      })
      .map(({ file }) => file)
      .sort();
  },
};

export default gate;
