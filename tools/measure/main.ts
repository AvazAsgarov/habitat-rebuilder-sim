/**
 * Plays matches with every robot and writes what came out. Options after `npm run measure --`:
 *
 *   --seeds 4            matches per robot and player (default 16)
 *   --robots tree-lifter only these robots, separated by commas; the others keep their numbers
 *   --processes 3        matches at the same time (default 4)
 *   --dry                only show the numbers
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { EXPERT, LEARNER } from '../../src/control/autopilot';
import { getRobot, ROBOTS } from '../../src/robots';
import { MEASURED } from '../../src/robots/measured';
import type { Answer, Job } from './jobs';
import { pickups } from './miss';
import { runAll } from './pool';
import { matchesOf, measurementOf } from './summary';
import { fillIn, markdownTable } from './table';

const JSON_FILE = 'src/robots/measured.json';
const DOCUMENTS = ['README.md', 'docs/robots/robots.md'];
const PLAYERS = { expert: EXPERT, learner: LEARNER } as const;

/** The longest jobs first, so that no process works alone at the end. */
const jobsFor = (robotIds: readonly string[], seeds: number): Job[] => [
  ...robotIds.flatMap((robotId) =>
    pickups(getRobot(robotId)).map((pickup): Job => ({ type: 'miss', robotId, ...pickup })),
  ),
  ...Array.from({ length: seeds }, (_, i) => i + 1).flatMap((seed) =>
    robotIds.flatMap((robotId) =>
      (['expert', 'learner'] as const).map((player): Job => ({
        type: 'match',
        robotId,
        player,
        skill: PLAYERS[player],
        seed,
      })),
    ),
  ),
];

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '16' },
      robots: { type: 'string', default: ROBOTS.map(({ id }) => id).join() },
      processes: { type: 'string', default: '4' },
      dry: { type: 'boolean', default: false },
    },
  });
  const robotIds = values.robots.split(',');
  const jobs = jobsFor(robotIds, Number(values.seeds));
  const start = performance.now();
  let done = 0;
  const answers = await runAll<Job, Answer>(jobs, Number(values.processes), (answer) => {
    done += 1;
    console.log(`${String(done).padStart(3)}/${jobs.length} ${describe(answer)}`);
  });

  const measured = ROBOTS.flatMap(({ id }) => {
    if (robotIds.includes(id)) return [measurementOf(answers, id)];
    return MEASURED.filter(({ robotId }) => robotId === id);
  });
  for (const robotId of robotIds) {
    for (const player of ['expert', 'learner'] as const) {
      const points = matchesOf(answers, robotId, player).map((match) => match.points);
      console.log(`${getRobot(robotId).name}, ${player}: ${points.join(' ')}`);
    }
  }
  const table = markdownTable(measured, (id) => getRobot(id).name);
  console.log(`\n${table}\n\n${((performance.now() - start) / 1000).toFixed(0)} seconds`);
  if (values.dry) return;
  writeFileSync(JSON_FILE, `${JSON.stringify(measured, null, 2)}\n`);
  for (const file of DOCUMENTS) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const filled = fillIn(text, table);
    if (filled !== text) writeFileSync(file, filled);
  }
}

function describe(answer: Answer): string {
  const { job } = answer;
  if ('allowed' in answer) {
    return `${job.robotId}: a pickup may miss by ${answer.allowed} mm`;
  }
  const { player, seed } = answer.job;
  const { points, trees, mishaps } = answer.match;
  const notes = Object.entries(mishaps).map(([name, times]) => `; ${times} x ${name}`);
  return `${job.robotId}, ${player} ${seed}: ${points} points, ${trees} trees${notes.join('')}`;
}
