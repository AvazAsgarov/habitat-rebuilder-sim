/**
 * Plays the matches of "Be the referee" and writes down what there is to call in each of them. Run it
 * when the bots, the physics or the list of matches have changed. Options after
 * `npm run measure:judged --`:
 *
 *   --only 2,5      only these matches; the others keep what is written about them
 *   --seeds 1-6     every match with each of these seeds instead of its own. Writes nothing
 *   --processes 3   matches at the same time (default 3)
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { MATCHES } from '../../src/modes/judging';
import { MEASURED_LOGS } from '../../src/modes/judging/measured';
import { runAll } from '../measure/pool';
import { describe } from './describe';
import type { JudgedAnswer, JudgedJob } from './worker';

const FILE = 'src/modes/judging/measured.json';

function seedsOf(range: string | undefined): (number | null)[] {
  if (range === undefined) return [null];
  const [first, last = first] = range.split('-').map(Number);
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i);
}

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      only: { type: 'string', default: MATCHES.map((_, i) => i + 1).join() },
      seeds: { type: 'string' },
      processes: { type: 'string', default: '3' },
    },
  });
  const seeds = seedsOf(values.seeds);
  const jobs = values.only
    .split(',')
    .map(Number)
    .flatMap((number) => seeds.map((seed): JudgedJob => ({ number, seed })));
  const answers = await runAll<JudgedJob, JudgedAnswer>(
    jobs,
    Number(values.processes),
    ({ job, log }) => console.log(`${job.number} ${job.seed ?? ''} ${describe(log)}`),
  );
  if (values.seeds) return;
  const logs = MATCHES.map(
    (_, i) => answers.find(({ job }) => job.number === i + 1)?.log ?? MEASURED_LOGS[i] ?? [],
  );
  const options = await resolveConfig(FILE);
  writeFileSync(FILE, await format(JSON.stringify(logs), { ...options, filepath: FILE }));
}
