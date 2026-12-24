/**
 * Plays matches with bots of every level and shows what came out. The levels themselves are the
 * table in src/control/bot/skills.ts. Options after `npm run measure:bot --`:
 *
 *   --seeds 1-4                  the matches to play (default 1-3)
 *   --robots tree-lifter         only these robots, separated by commas
 *   --skills rookie,champion     only these levels
 *   --foe "on the bumper"        an opponent of src/control/bot/testing.ts, or a level for a bot
 *   --processes 2                matches at the same time (default 2)
 */
import { parseArgs } from 'node:util';
import { BOT_SKILLS, type BotSkill } from '../../src/control/bot';
import { FOES } from '../../src/control/bot/testing';
import { getRobot, ROBOTS } from '../../src/robots';
import { runAll } from '../measure/pool';
import type { BotAnswer, BotJob } from './match';

const average = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '1-3' },
      robots: { type: 'string', default: ROBOTS.map(({ id }) => id).join() },
      skills: { type: 'string', default: BOT_SKILLS.join() },
      foe: { type: 'string', default: 'nobody' },
      processes: { type: 'string', default: '2' },
    },
  });
  const [first = 1, last = first] = values.seeds.split('-').map(Number);
  const robotIds = values.robots.split(',');
  const skills = values.skills.split(',') as BotSkill[];
  const foe = values.foe as BotJob['foe'];
  if (foe !== 'nobody' && !(foe in FOES) && !BOT_SKILLS.some((skill) => skill === foe)) {
    throw new Error(`Unknown opponent: ${foe}. There are ${Object.keys(FOES).join(', ')}`);
  }
  const jobs = Array.from({ length: last - first + 1 }, (_, i) => first + i).flatMap((seed) =>
    robotIds.flatMap((robotId) => skills.map((skill): BotJob => ({ robotId, skill, seed, foe }))),
  );
  const answers = await runAll<BotJob, BotAnswer>(jobs, Number(values.processes), (answer) =>
    console.log(describe(answer)),
  );

  console.log(`\nPoints against ${foe}, average of ${last - first + 1}:`);
  console.log(['', ...skills].map((text) => text.padEnd(16)).join(''));
  for (const robotId of robotIds) {
    const cells = skills.map((skill) => {
      const own = answers.filter(({ job }) => job.robotId === robotId && job.skill === skill);
      const points = average(own.map((answer) => answer.points)).toFixed(0);
      return `${points} (${average(own.map(({ trees }) => trees)).toFixed(1)} trees)`;
    });
    console.log([getRobot(robotId).name, ...cells].map((text) => text.padEnd(16)).join(''));
  }
  const cost = average(answers.map((answer) => answer.cost)).toFixed(3);
  const slow = answers.reduce((sum, { slowSteps }) => sum + slowSteps, 0);
  console.log(`\n${cost} ms for each physics step, ${slow} steps over 4 ms`);
}

function describe({ job, ...answer }: BotAnswer): string {
  const { points, trees, foePoints, penalties, stood, rescues, cost, worst, slowSteps } = answer;
  return [
    `${job.robotId}, ${job.skill} ${job.seed}: ${points} points, ${trees} trees`,
    ...(job.foe === 'nobody' ? [] : [`opponent ${foePoints}`]),
    ...(penalties.length > 0 ? [penalties.join(' ')] : []),
    ...(rescues > 0 ? [`${rescues} rescues`] : []),
    `stood ${stood.seconds.toFixed(1)} s from ${stood.since.toFixed(0)} s`,
    `${cost.toFixed(3)} ms, at most ${worst.toFixed(1)}, ${slowSteps} slow`,
  ].join('; ');
}
