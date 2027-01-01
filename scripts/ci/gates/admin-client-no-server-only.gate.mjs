// Gate: files that call createAdminClient() without being server-only. The admin
// client bypasses row-level security, so a file calling it must either import
// 'server-only' or be server by definition (route.ts, a 'use server' file).
// Covers the file that defines it too. The number of such files only goes down.
import {
  ADMIN_MODULE,
  callsAdminClient,
  directives,
  isServerOnly,
  scannedSources,
} from './admin-client.mjs';

const isRoute = (file) => /(^|\/)route\.tsx?$/.test(file);

const gate = {
  id: 'admin-client-no-server-only',
  title: 'Files calling createAdminClient() without server-only',
  why: 'The admin client stays on the server: add `import "server-only"` to the file, or move the call into a route handler or a `use server` file.',
  collect(repoRoot) {
    const { sources } = scannedSources(repoRoot);
    return sources
      .filter(({ file, text }) => file === ADMIN_MODULE || callsAdminClient(text))
      .filter(({ file, text }) => !isServerOnly(text) && !isRoute(file))
      .filter(({ text }) => !directives(text).includes('use server'))
      .map(({ file }) => file)
      .sort();
  },
};

export default gate;
