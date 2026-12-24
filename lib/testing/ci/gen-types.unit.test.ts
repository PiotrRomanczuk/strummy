import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * `npm run db:types` and `db:types:check` when the type generator fails.
 * `supabase` and `docker` are stubs on PATH; the failure messages are the ones
 * CLI 2.107.0 prints.
 */

const SCRIPT = join(process.cwd(), 'scripts/database/gen-types.sh');
const TYPES = 'export type Database = { public: Record<string, never> };\n';
const COMMITTED = `// Generated file\n\n${TYPES}`;
// Stands for the database password, which no run may print.
const CANARY = 'canary/7f&3*';

// Notes the registry of every call, then runs the test's generator; `$5` there is
// the connection string (`gen types typescript --db-url <it>`).
const SUPABASE_STUB = `#!/usr/bin/env bash
echo "\${SUPABASE_INTERNAL_IMAGE_REGISTRY:-default}" >> "$FAKE_DIR/calls"
eval "$FAKE_GENERATOR"
`;
// Answers the script's `docker exec … printenv`, which reads that password.
const DOCKER_STUB = '#!/usr/bin/env bash\necho "$FAKE_CANARY"\n';

const WORKS = 'printf %s "$FAKE_TYPES"';
const refusedWith = (reason: string) => `
  echo "Unable to find image 'public.ecr.aws/supabase/postgres-meta:v0.96.1' locally" >&2
  echo "docker: Error response from daemon: ${reason}" >&2
  exit 1`;
// The connection string as given and as the CLI re-encodes it, the password alone,
// and a signed download address: none of these may reach the log.
const LEAKY = `
  echo "NotFound: ChildProcess.spawn (docker run --env PG_META_DB_URL=$5 --env X=1)" >&2
  echo "PG_META_DB_URL=postgresql://postgres:canary%2F7f@127.0.0.1:55322/postgres" >&2
  echo "connected with $FAKE_CANARY" >&2
  echo 'Get "https://cdn.example/blob?Signature=canary&Id=1": Forbidden' >&2
  exit 1`;

let dir: string;

const run = (generator: string, options: { args?: string[]; canary?: string } = {}) =>
  spawnSync('bash', [SCRIPT, ...(options.args ?? ['--check'])], {
    cwd: dir,
    encoding: 'utf8',
    // Not the caller's environment: it may name a real database.
    env: {
      NODE_ENV: 'test',
      HOME: dir,
      PATH: `${dir}:${process.env.PATH}`,
      TMPDIR: join(dir, 'tmp'),
      FAKE_DIR: dir,
      FAKE_GENERATOR: generator,
      FAKE_CANARY: options.canary ?? CANARY,
      FAKE_TYPES: TYPES,
    },
  });
const registriesAsked = () => readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n');
const committedFile = () => readFileSync(join(dir, 'database.types.ts'), 'utf8');

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'gen-types-'));
  mkdirSync(join(dir, 'tmp'));
  writeFileSync(join(dir, 'database.types.ts'), COMMITTED);
  Object.entries({ supabase: SUPABASE_STUB, docker: DOCKER_STUB }).forEach(([name, body]) => {
    writeFileSync(join(dir, name), body);
    chmodSync(join(dir, name), 0o755);
  });
});

afterEach(() => {
  const leftBehind = readdirSync(join(dir, 'tmp'));
  rmSync(dir, { recursive: true, force: true });
  expect(leftBehind).toEqual([]);
});

describe('gen-types.sh', () => {
  it('passes when the committed file matches the schema', () => {
    const result = run(`echo "Connecting to 127.0.0.1 55322" >&2; ${WORKS}`);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('reports drift when it does not', () => {
    const result = run('echo "export type Database = { changed: true };"');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('DRIFT');
  });

  it('fails when the generator exits cleanly but prints nothing', () => {
    expect(run('exit 0').status).toBe(2);
  });

  it('shows what the generator said, without the password or a signed address', () => {
    const result = run(LEAKY);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Type generation produced no output');
    expect(result.stderr).toContain('NotFound: ChildProcess.spawn (docker run');
    expect(result.stderr).toContain('Get "https://cdn.example/blob?<query>": Forbidden');
    expect(result.stdout + result.stderr).not.toContain('canary');
  });

  it('keeps the image name readable when the password is the CLI default', () => {
    const result = run(`echo "docker run $5" >&2; ${refusedWith('manifest unknown')}`, {
      canary: 'postgres',
    });
    expect(result.stderr).not.toContain('postgres:postgres@');
    expect(result.stderr).toContain('public.ecr.aws/supabase/postgres-meta:v0.96.1');
  });

  it.each([
    'error from registry: Data limit exceeded',
    'error from registry: Rate exceeded',
    'toomanyrequests: Rate exceeded',
  ])('asks Docker Hub once, and says so, after "%s"', (reason) => {
    const result = run(
      `if [ "$SUPABASE_INTERNAL_IMAGE_REGISTRY" = docker.io ]; then ${WORKS}; exit; fi
      ${refusedWith(reason)}`
    );
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('::warning::');
    expect(registriesAsked()).toEqual(['default', 'docker.io']);
  });

  it('gives up when Docker Hub fails too', () => {
    const result = run(refusedWith('error from registry: Data limit exceeded'));
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Data limit exceeded');
    expect(registriesAsked()).toHaveLength(2);
  });

  it('does not retry any other failure', () => {
    expect(run(refusedWith('manifest unknown')).status).toBe(2);
    expect(registriesAsked()).toHaveLength(1);
  });

  // In an AI agent's session the CLI prints its error as JSON on stdout.
  it('never writes a failed generation into the file', () => {
    const result = run(`echo '{"_tag":"Error","error":{"message":"boom"}}'; exit 1`, { args: [] });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('boom');
    expect(committedFile()).toBe(COMMITTED);
  });

  it('writes the generated types under the existing header', () => {
    writeFileSync(join(dir, 'database.types.ts'), '// Generated file\n\nold\n');
    expect(run(WORKS, { args: [] }).status).toBe(0);
    expect(committedFile()).toBe(COMMITTED);
  });
});
