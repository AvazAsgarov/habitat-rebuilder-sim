/**
 * Plays the matches of "Be the referee" and writes down what there is to call in each of them. Run it
 * when the bots, the physics or the list of matches have changed. Options after
 * `npm run measure:judged --`:
 *
 *   --only 2,5      only these matches; the others keep what is written about them
 *   --seeds 1-8     tries these seeds and takes the best one for each match, instead of the last choice
 *   --processes 3   matches at the same time (default 3)
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { MATCHES } from '../../src/modes/judging';
import { SEEDS } from '../../src/modes/judging/matches';
import { MEASURED_LOGS } from '../../src/modes/judging/measured';
import { runAll } from '../measure/pool';
import { describe, isHeldAsTold, worthOf } from './describe';
import type { JudgedAnswer, JudgedJob } from './worker';

const FOLDER = 'src/modes/judging';

async function save(name: string, content: unknown): Promise<void> {
  const filepath = `${FOLDER}/${name}.json`;
  const options = await resolveConfig(filepath);
  writeFileSync(filepath, await format(JSON.stringify(content), { ...options, filepath }));
}

function seedsOf(range: string): number[] {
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
  const jobs = values.only
    .split(',')
    .map(Number)
    .flatMap((number) => {
      const seeds = values.seeds ? seedsOf(values.seeds) : [SEEDS[number - 1] ?? 1];
      return seeds.map((seed): JudgedJob => ({ number, seed }));
    });
  const answers = await runAll<JudgedJob, JudgedAnswer>(
    jobs,
    Number(values.processes),
    ({ job, log }) => console.log(`${job.number}, seed ${job.seed}: ${describe(log)}`),
  );
  const chosen = MATCHES.map((match, i) => {
    const mine = answers.filter(({ job }) => job.number === i + 1);
    const asTold = mine.filter(({ log }) => isHeldAsTold(log, match));
    if (mine.length > 0 && asTold.length === 0)
      console.log(`${i + 1}: with no seed a piece is held as told, so try other ones`);
    const [best] = (asTold.length > 0 ? asTold : mine).sort(
      (a, b) => worthOf(b.log) - worthOf(a.log) || a.job.seed - b.job.seed,
    );
    if (!best) return { seed: SEEDS[i] ?? 1, log: MEASURED_LOGS[i] ?? [] };
    console.log(`${i + 1}: seed ${best.job.seed}`);
    return { seed: best.job.seed, log: best.log };
  });
  await save(
    'seeds',
    chosen.map(({ seed }) => seed),
  );
  await save(
    'measured',
    chosen.map(({ log }) => log),
  );
}
