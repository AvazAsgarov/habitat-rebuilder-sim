/**
 * Reads from finished checks on GitHub how long each test took, and writes it into
 * `tests/groups/times.json`. The groups are shared out by it. Usage, with the numbers of a few runs of
 * "Check and deploy": node tools/checks/times.ts <run> <run> <run>
 * No two machines are equally fast, so the mean of a few runs is better than one.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

type Kind = 'units' | 'browser';
type Seconds = Readonly<Record<string, number>>;

const UNITS: Readonly<Record<string, number>> = { ms: 0.001, s: 1, m: 60 };
const LINES: Readonly<Record<Kind, RegExp>> = {
  units: /✓ (?<name>\S+\.test\.ts) \(\d+ tests?.*?\) (?<time>[\d.]+)(?<unit>ms|s)\b/,
  browser:
    /✓ +\d+ \[\w+\] › tests\/e2e\/(?<file>[^:]+):\d+:\d+ › (?<name>.+?)(?: \(retry #\d+\))? \((?<time>[\d.]+)(?<unit>ms|s|m)\)$/,
};

/** The passed tests of a log, and their seconds. */
export function secondsIn(log: string, kind: Kind): Seconds {
  const plain = log.replace(/\u001b\[[\d;]*m/g, '');
  return Object.fromEntries(
    plain.split(/\r?\n/).flatMap((line) => {
      const found = LINES[kind].exec(line)?.groups;
      if (!found) return [];
      const { file, name, time, unit } = found;
      return [[file ? `${file} › ${name}` : name, Number(time) * UNITS[unit!]!]];
    }),
  );
}

/** A test that takes less than this counts as a usual one. A finer list makes the groups no more equal. */
const SLOW = 20;

/** Only the slow ones get a line of their own. The others count as what they take on average. */
export function timesOf(runs: readonly Seconds[]) {
  const names = [...new Set(runs.flatMap((run) => Object.keys(run)))].sort();
  const all = names.map((name) => {
    const seen = runs.flatMap((run) => run[name] ?? []);
    return { name, seconds: seen.reduce((sum, value) => sum + value, 0) / seen.length };
  });
  const quick = all.filter(({ seconds }) => seconds < SLOW);
  const usual = quick.reduce((sum, { seconds }) => sum + seconds, 0) / Math.max(1, quick.length);
  const slow = all.filter(({ seconds }) => seconds >= SLOW);
  return {
    usual: Number(usual.toFixed(1)),
    slow: Object.fromEntries(slow.map(({ name, seconds }) => [name, Math.round(seconds)])),
  };
}

const gh = (...args: string[]): string =>
  execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 2 ** 28 });

function secondsOfRun(run: string, kind: Kind): Seconds {
  const { jobs } = JSON.parse(gh(`repos/{owner}/{repo}/actions/runs/${run}/jobs?per_page=100`)) as {
    jobs: { id: number; name: string; conclusion: string | null }[];
  };
  const group = kind === 'units' ? /^Test group/ : /^Browser group/;
  const logs = jobs
    .filter(({ name, conclusion }) => group.test(name) && conclusion !== 'cancelled')
    .map(({ id }) =>
      gh('--allow-escape-sequences', `repos/{owner}/{repo}/actions/jobs/${id}/logs`),
    );
  return Object.assign({}, ...logs.map((log) => secondsIn(log, kind))) as Seconds;
}

if (import.meta.main) {
  const runs = process.argv.slice(2);
  if (runs.length === 0) throw new Error('Name at least one run of "Check and deploy"');
  const read = (kind: Kind) => timesOf(runs.map((run) => secondsOfRun(run, kind)));
  const times = { units: read('units'), browser: read('browser') };
  writeFileSync('tests/groups/times.json', `${JSON.stringify(times, null, 2)}\n`);
}
