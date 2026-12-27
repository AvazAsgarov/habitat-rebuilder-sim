/**
 * Plays the matches of "Be the referee" and writes down what there is to call in each of them. Run it
 * when the bots, the physics or the list of matches have changed. Options after
 * `npm run measure:judged --`:
 *
 *   --only 2,5      only these matches; the others keep what is written about them
 *   --seeds 1-8     tries these seeds and takes the best one for each match, instead of the last choice
 *   --part 2/9      only the second ninth of these matches
 *   --save a.json   keeps the results in a file, and leaves the project alone
 *   --join folder   plays nothing, but puts such files together
 *   --processes 3   matches at the same time (default 3)
 *
 * GitHub plays all of it on many machines: .github/workflows/measure-judged.yml.
 */
import { parseArgs } from 'node:util';
import { MATCHES } from '../../src/modes/judging';
import { fingerprintOf } from '../../src/modes/judging/fingerprint';
import { SEEDS } from '../../src/modes/judging/matches';
import { MEASURED_LOGS } from '../../src/modes/judging/measured';
import { writeFormatted, writeJson } from '../measure/files';
import { answersFor, areKept, expectAll, PART_OPTIONS, seedsOf } from '../measure/parts';
import { describe, isHeldAsTold, worthOf } from './describe';
import type { JudgedAnswer, JudgedJob } from './worker';

const FOLDER = 'src/modes/judging';

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      only: { type: 'string', default: MATCHES.map((_, i) => i + 1).join() },
      seeds: { type: 'string' },
      ...PART_OPTIONS,
      processes: { type: 'string', default: '3' },
    },
  });
  const jobs = values.only
    .split(',')
    .map(Number)
    .flatMap((number) => {
      if (!MATCHES[number - 1]) throw new Error(`There is no match ${number}`);
      const seeds = values.seeds ? seedsOf(values.seeds) : [SEEDS[number - 1] ?? 1];
      return seeds.map((seed): JudgedJob => ({ number, seed }));
    });
  const answers = await answersFor<JudgedJob, JudgedAnswer>(jobs, values, ({ job, log }) =>
    console.log(`${job.number}, seed ${job.seed}: ${describe(log)}`),
  );
  if (areKept(answers, values)) return;
  expectAll(jobs, answers);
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
  const [seeds, logs] = [chosen.map(({ seed }) => seed), chosen.map(({ log }) => log)];
  await writeFormatted(`${FOLDER}/seeds.json`, JSON.stringify(seeds));
  await writeFormatted(`${FOLDER}/measured.json`, JSON.stringify(logs));
  await writeJson(`${FOLDER}/fingerprints.json`, logs.map(fingerprintOf));
}
