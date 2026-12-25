#!/usr/bin/env node
// Cost guard for GitHub Actions runners (OpenProject #3059, 2026-12-07). The
// repo is public, so standard GitHub-hosted runners cost nothing — but larger
// runners (`ubuntu-latest-8-cores`, GPU, a runner `group:`) are billed even on
// a public repository, and an expression can send a job to one without anyone
// noticing in review. macOS, Windows and arm are free here only while the repo
// stays public and cost more than x64 Linux once it is private, so they are
// refused too until someone adds a label to FREE on purpose. This fails when
// any `runs-on` in .github/workflows is not one of:
//
//   ubuntu-latest · ubuntu-26.04 · ubuntu-24.04 · ubuntu-22.04   standard x64 Linux
//   a label set that includes `self-hosted`                       the owner's own machines
//
// All four are standard runners for public repositories (docs.github.com →
// GitHub-hosted runners, checked 2026-12-07; ubuntu-latest ran on the 26.04
// image that day).
//
//   node scripts/ci/check-workflow-runners.mjs [workflows-dir]
//
// No YAML dependency: `runs-on` is read line by line (scalar, `[a, b]`, block
// list), and comments and block scalars (`run: |`) are skipped.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const FREE = new Set(['ubuntu-latest', 'ubuntu-26.04', 'ubuntu-24.04', 'ubuntu-22.04']);
const REASON =
  'larger runners are billed even on public repositories, and macOS, Windows and arm ' +
  'cost more than x64 Linux once a repository is private';

const indentOf = (line) => line.length - line.trimStart().length;
const unquote = (text) => text.trim().replace(/^(['"])(.*)\1$/, '$2');

/** The line without a trailing `# comment`; a `#` inside quotes stays. */
function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

/** A label set may run here: one free hosted label, or any set with `self-hosted`. */
function isAllowed(labels) {
  if (labels.length === 0 || labels.some((label) => label.includes('${{'))) return false;
  if (labels.includes('self-hosted')) return true;
  return labels.length === 1 && FREE.has(labels[0]);
}

/** The value of a `runs-on:` whose labels follow on the next, deeper lines. */
function blockValue(lines, start, indent) {
  const items = [];
  let isObject = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = stripComment(lines[i]);
    if (!line.trim()) continue;
    if (indentOf(line) <= indent) break;
    const item = line.trim().match(/^-\s*(.*)$/);
    // Not a list item: `group:` / `labels:` — a runner group, possibly a paid one.
    if (!item) isObject = true;
    items.push(item ? unquote(item[1]) : line.trim());
  }
  return { labels: isObject ? [] : items, shown: items.join(', ') || '(empty)' };
}

/** Every `runs-on` of one workflow file: `{ job, value, ok }`. */
function runsOnEntries(text) {
  const lines = text.split(/\r?\n/);
  const found = [];
  let inJobs = false;
  let jobIndent = null;
  let job = '?';
  let scalarKey = null; // column of the key whose block scalar (`run: |`) we are inside
  for (let i = 0; i < lines.length; i++) {
    const line = stripComment(lines[i]);
    if (!line.trim()) continue;
    const indent = indentOf(line);
    if (scalarKey !== null && indent > scalarKey) continue;
    scalarKey = null;
    if (indent === 0) inJobs = /^jobs:\s*$/.test(line);
    if (inJobs && indent > 0 && (jobIndent === null || indent === jobIndent)) {
      const key = line.match(/^\s*([\w-]+):\s*$/);
      if (key) [jobIndent, job] = [indent, key[1]];
    }
    // `- run: |` → the key `run` sits after the dash; deeper lines are the scalar's text.
    if (/:\s*[|>][-+0-9]*$/.test(line)) scalarKey = line.match(/^\s*(?:-\s+)?/)[0].length;
    const runsOn = line.match(/^\s*(?:-\s+)?runs-on:\s*(.*)$/);
    if (!runsOn) continue;
    const raw = runsOn[1].trim();
    let labels;
    let shown = raw;
    if (raw === '') ({ labels, shown } = blockValue(lines, i, indent));
    else if (raw.startsWith('[')) labels = raw.slice(1, -1).split(',').map(unquote);
    else if (raw.startsWith('{')) labels = [];
    else labels = [unquote(raw)];
    found.push({ job, value: shown, ok: isAllowed(labels.filter(Boolean)) });
  }
  return found;
}

function main(dir) {
  const files = readdirSync(dir)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();
  const problems = [];
  let count = 0;
  for (const name of files) {
    for (const entry of runsOnEntries(readFileSync(join(dir, name), 'utf8'))) {
      count += 1;
      if (!entry.ok)
        problems.push(`${join(dir, name)}: job "${entry.job}": runs-on: ${entry.value}`);
    }
  }
  if (files.length > 0 && count === 0) {
    console.error(`No runs-on found in ${dir} — the path or this parser is wrong.`);
    process.exit(1);
  }
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    console.error(
      `\n${problems.length} job(s) not on an allowed runner (${[...FREE].join(', ')}, or a ` +
        `self-hosted label set): ${REASON}.`
    );
    process.exit(1);
  }
  console.log(
    `OK: ${count} runs-on values in ${files.length} workflow files, all on free runners.`
  );
}

main(process.argv[2] ?? '.github/workflows');
