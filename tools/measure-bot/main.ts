/**
 * Plays matches with bots of every level and shows what came out. The levels themselves are the
 * table in src/control/bot/skills.ts. Without options every level plays alone with every robot, and
 * the averages go into src/control/bot/measured.json and the documents. Options after
 * `npm run measure:bot --`:
 *
 *   --seeds 1-4                  the matches to play (default 1-6)
 *   --robots tree-lifter         only these robots, separated by commas
 *   --skills rookie,champion     only these levels
 *   --foe "on the bumper"        an opponent of src/control/bot/testing.ts, or a level for a bot
 *   --pairs                      with a bot as opponent: every robot against every robot
 *   --processes 2                matches at the same time (default 1)
 *
 * With --robots, --skills or --foe it only shows the numbers and writes nothing.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BOT_SKILLS, type BotSkill } from '../../src/control/bot';
import { FOES } from '../../src/control/bot/testing';
import { getRobot, ROBOTS } from '../../src/robots';
import { runAll } from '../measure/pool';
import { fillIn } from '../measure/table';
import type { BotAnswer, BotJob } from './match';
import { BOT_MARKS, botMeasurementOf, botTable, oddities } from './summary';

const JSON_FILE = 'src/control/bot/measured.json';
const DOCUMENTS = ['docs/robots/robots.md'];
const nameOf = (robotId: string): string => getRobot(robotId).name;

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '1-6' },
      robots: { type: 'string' },
      skills: { type: 'string' },
      foe: { type: 'string', default: 'nobody' },
      pairs: { type: 'boolean', default: false },
      processes: { type: 'string', default: '1' },
    },
  });
  const [first = 1, last = first] = values.seeds.split('-').map(Number);
  const robotIds = values.robots?.split(',') ?? ROBOTS.map(({ id }) => id);
  const skills = (values.skills?.split(',') ?? BOT_SKILLS) as BotSkill[];
  const foe = values.foe as BotJob['foe'];
  const isBot = BOT_SKILLS.some((skill) => skill === foe);
  if (foe !== 'nobody' && !(foe in FOES) && !isBot) {
    throw new Error(`Unknown opponent: ${foe}. There are ${Object.keys(FOES).join(', ')}`);
  }
  if (values.pairs && !isBot) throw new Error('--pairs needs a bot: --foe champion');
  const jobs = Array.from({ length: last - first + 1 }, (_, i) => first + i).flatMap((seed) =>
    robotIds.flatMap((robotId) =>
      (values.pairs ? robotIds : [robotId]).flatMap((foeRobot) =>
        skills.map((skill): BotJob => ({ robotId, skill, seed, foe, foeRobot })),
      ),
    ),
  );
  const answers = await runAll<BotJob, BotAnswer>(jobs, Number(values.processes), (answer) =>
    console.log(describe(answer)),
  );

  const measured = robotIds.map((robotId) => botMeasurementOf(answers, robotId));
  const table = botTable(measured, nameOf, skills);
  const odd = answers.flatMap((answer) =>
    oddities(answer).map((what) => `${titleOf(answer)}: ${what}`),
  );
  const cost = answers.reduce((sum, answer) => sum + answer.cost, 0) / answers.length;
  const slow = answers.reduce((sum, { slowSteps }) => sum + slowSteps, 0);
  console.log(`\nAgainst ${foe}, ${answers.length} matches:\n\n${table}`);
  console.log(`\nWorth a look: ${odd.length === 0 ? 'nothing' : `\n${odd.join('\n')}`}`);
  console.log(`\n${cost.toFixed(3)} ms for each physics step, ${slow} steps over 4 ms`);
  if (values.robots || values.skills || foe !== 'nobody') return;
  writeFileSync(JSON_FILE, `${JSON.stringify(measured, null, 2)}\n`);
  for (const file of DOCUMENTS) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const filled = fillIn(text, table, BOT_MARKS);
    if (filled !== text) writeFileSync(file, filled);
  }
}

function titleOf({ job: { robotId, skill, seed, foe, foeRobot } }: BotAnswer): string {
  const rival = BOT_SKILLS.some((level) => level === foe) ? ` against ${foeRobot}` : '';
  return `${robotId}, ${skill} ${seed}${rival}`;
}

function describe(answer: BotAnswer): string {
  const { job, points, trees, foePoints, penalties, stood, cost, worst, slowSteps } = answer;
  return [
    `${titleOf(answer)}: ${points} points, ${trees} trees`,
    ...(job.foe === 'nobody' ? [] : [`opponent ${foePoints}`]),
    ...(penalties.length > 0 ? [penalties.join(' ')] : []),
    `stood ${stood.seconds.toFixed(1)} s from ${stood.since.toFixed(0)} s`,
    `${cost.toFixed(3)} ms, at most ${worst.toFixed(1)}, ${slowSteps} slow`,
  ].join('; ');
}
