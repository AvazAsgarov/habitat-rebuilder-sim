/**
 * Plays the strategy lab without the page and shows what it would say. Options after
 * `npm run measure:lab --`:
 *
 *   --seeds 1-8             the fields to play on (default 1-8)
 *   --robots tree-lifter    only these robots, separated by commas
 *   --pace full             the robot speed (default full)
 *   --rival champion        a bot with the same robot on the other side (default nobody)
 *   --processes 2           matches at the same time (default 1)
 */
import { parseArgs } from 'node:util';
import { BUILDING_PLANS, type BotSkill } from '../../src/control/bot';
import type { Pace } from '../../src/control/types';
import { curveOf, summaryOf, verdictOn } from '../../src/modes/lab';
import { ROBOTS } from '../../src/robots';
import { runAll } from '../measure/pool';
import type { LabAnswer, LabJob } from './worker';

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '1-8' },
      robots: { type: 'string', default: ROBOTS.map(({ id }) => id).join() },
      pace: { type: 'string', default: 'full' },
      rival: { type: 'string', default: 'nobody' },
      processes: { type: 'string', default: '1' },
    },
  });
  const [first = 1, last = first] = values.seeds.split('-').map(Number);
  const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const jobs = values.robots.split(',').flatMap((robotId) =>
    seeds.flatMap((seed) =>
      BUILDING_PLANS.map((plan): LabJob => ({
        choice: {
          robotId,
          pace: values.pace as Pace,
          treeValue: 140,
          ...(values.rival !== 'nobody' && {
            opponent: { robotId, skill: values.rival as BotSkill },
          }),
        },
        plan,
        seed,
      })),
    ),
  );
  const answers = await runAll<LabJob, LabAnswer>(jobs, Number(values.processes), ({ run }) =>
    console.log(describe(run)),
  );
  for (const robotId of values.robots.split(',')) {
    const runs = answers.filter(({ choice }) => choice.robotId === robotId).map(({ run }) => run);
    console.log(`\n${robotId}, ${values.pace}, against ${values.rival}`);
    for (const plan of BUILDING_PLANS) {
      const own = runs.filter((run) => run.plan === plan);
      const curve = curveOf(own.map(({ seconds }) => seconds));
      const steps = curve.filter((_, at) => at % 20 === 0).map(({ middle }) => middle);
      console.log(plan.padEnd(14), steps.join(' '), JSON.stringify(summaryOf(own)));
    }
    console.log(JSON.stringify(verdictOn(runs, BUILDING_PLANS)));
  }
}

const describe = ({ plan, seed, result }: LabAnswer['run']): string =>
  `${result.robotId} ${plan} ${seed}: ${result.score.total} points, ${result.score.trees} trees`;
