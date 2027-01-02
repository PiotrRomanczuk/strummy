/**
 * @jest-environment node
 *
 * The report reads production and its output is public (job log and summary of a
 * public repository), so it may hold counts only — and a database that does not
 * answer must not read as "no findings". `docker` is a stub here: no database.
 */
import { spawnSync } from 'child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const SCRIPT = join(__dirname, 'check-test-data.sh');
const ROW = 'a-row-from-the-database';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'check-test-data-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Runs the report; `psql` is the bash that answers each query: $sql, asked of $container. */
function report(psql: string) {
  const docker = join(dir, 'docker');
  const out = join(dir, 'report.txt');
  writeFileSync(
    docker,
    `#!/usr/bin/env bash
[ "$3" = true ] && exit 0
container="$2" sql="\${!#}"
${psql}
`
  );
  chmodSync(docker, 0o755);
  writeFileSync(out, 'the report of an earlier run');
  const { status, stdout, stderr } = spawnSync('bash', [SCRIPT, out], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
  });
  return { status, stdout, stderr, file: readFileSync(out, 'utf8') };
}

/** Like the real thing: only a count(*) comes back as a number, anything else as rows. */
const answer = (count: number) =>
  `case "$sql" in "select count(*) from"*) echo ${count} ;; *) echo "${ROW}" ;; esac`;

describe('check-test-data.sh', () => {
  it('asks for counts only and writes the same report to the log and the file', () => {
    const { status, stdout, stderr, file } = report(answer(0));
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    expect(stdout).not.toContain(ROW);
    expect(stdout.match(/^- \[(prod|dev)\] .*: 0$/gm)).toHaveLength(6);
    expect(stdout).toContain('no critical findings');
    expect(file).toBe(stdout);
  });

  it('reads each number from the database its line names', () => {
    const { stdout } = report(`case "$container" in
  *Production) echo 7 ;;
  *Development) echo 12 ;;
esac`);
    expect(stdout.match(/^- \[prod\] .*: 7$/gm)).toHaveLength(4);
    expect(stdout.match(/^- \[dev\] .*: 12$/gm)).toHaveLength(2);
  });

  it('reports a finding without failing the build', () => {
    const { status, stdout } = report(answer(3));
    expect(status).toBe(0);
    expect(stdout).not.toContain(ROW);
    expect(stdout).toContain('Result: CRITICAL');
    expect(stdout).not.toContain('no critical findings');
  });

  it.each([
    ['an empty reply', 'exit 0'],
    ['a failed query', 'echo "ERROR: relation does not exist" >&2; exit 1'],
    ['a reply that is not a number', `echo "${ROW}"`],
  ])('fails on %s instead of reporting no findings', (_, psql) => {
    const { status, stdout, stderr, file } = report(psql);
    expect(status).toBe(2);
    expect(stderr).toContain('select count(*)');
    expect(stdout + file).toBe('');
    expect(stdout + stderr).not.toContain(ROW);
  });

  it.each([1, 2, 3, 4, 5, 6])('fails when only query %i of the six is not answered', (nth) => {
    const { status, stdout, file } = report(`echo >> "${dir}/calls"
[ "$(wc -l < "${dir}/calls")" -eq ${nth} ] && exit 1
echo 0`);
    expect(status).toBe(2);
    expect(stdout + file).toBe('');
  });

  it("keeps psql's own message in the log", () => {
    const { stderr } = report('echo "ERROR: relation does not exist" >&2; exit 1');
    expect(stderr).toContain('ERROR: relation does not exist');
  });
});
