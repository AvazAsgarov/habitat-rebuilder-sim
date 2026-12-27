/**
 * Plays matches and drills with every robot and writes what came out. Options after
 * `npm run measure --`:
 *
 *   --seeds 4            matches per robot and player (default 16)
 *   --drill-seeds 16     drills per robot and speed for the learner (default 48)
 *   --robots tree-lifter only these robots, separated by commas; the others keep their numbers
 *   --paces calm,full    drills only at these robot speeds; the others keep their numbers
 *   --only drills        only the drills, only the matches, or one drill such as ramp-run. Also one
 *                        situation: last-seconds/missing-cone
 *   --part 2/20          only every 20th of them, from the second one on
 *   --save part.json     keep the results in a file, and leave the project alone
 *   --join folder        play nothing, but put such files together. Say the other options again
 *   --processes 3        matches at the same time (default 4)
 *   --dry                only show the numbers
 *
 * GitHub plays all of it on many machines: measure-robots.yml and measure-drills.yml in
 * .github/workflows.
 *
 * A situation with two choices is 468 runs. That takes about 5 minutes on four free cores, and
 * several times as long on a computer that has other work. For a first look `--drill-seeds 2 --dry`
 * is enough. A run that is stopped keeps nothing, not even with --save, because the file is written
 * at the end. When it could be stopped, play it in parts and put them together with the same options:
 *
 *   mkdir ../parts
 *   npm run measure -- --only last-seconds/missing-cone --part 1/3 --save ../parts/1.json
 *   npm run measure -- --only last-seconds/missing-cone --join ../parts
 */
import { parseArgs } from 'node:util';
import { EXPERT, LEARNER, type Accuracy } from '../../src/control/autopilot';
import { needsSlowKey } from '../../src/control/slow-bumper';
import type { Pace } from '../../src/control/types';
import drillData from '../../src/modes/measured-drills.json';
import type { Measured } from '../../src/modes/star-targets';
import { COURSES, type MeasuredCourse } from '../../src/modes/testing/courses';
import { PACES } from '../../src/progress';
import { getRobot, ROBOTS } from '../../src/robots';
import { MEASURED } from '../../src/robots/measured';
import type { Answer, Job } from './jobs';
import { fillDocuments, writeJson } from './files';
import { pickups } from './miss';
import { answersFor, areKept, expectAll, PART_OPTIONS } from './parts';
import { withoutRepeats } from './repeats';
import { matchesOf, measurementOf, runsOf, WAYS } from './summary';
import { markdownTable } from './table';

const MATCHES_FILE = 'src/robots/measured.json';
const DRILLS_FILE = 'src/modes/measured-drills.json';
const DOCUMENTS = ['README.md', 'docs/robots/robots.md'];
const PLAYERS = { expert: EXPERT, learner: LEARNER } as const;

const runs = (robotIds: readonly string[], seeds: number) =>
  Array.from({ length: seeds }, (_, i) => i + 1).flatMap((seed) =>
    robotIds.flatMap((robotId) =>
      (['expert', 'learner'] as const).map((player) => ({
        robotId,
        player,
        accuracy: PLAYERS[player],
        seed,
      })),
    ),
  );

/** The longest jobs first, so that no process works alone at the end. */
const matchJobs = (robotIds: readonly string[], seeds: number): Job[] => [
  ...robotIds.flatMap((robotId) =>
    pickups(getRobot(robotId)).map((pickup): Job => ({ type: 'miss', robotId, ...pickup })),
  ),
  ...runs(robotIds, seeds).map((run): Job => ({ type: 'match', ...run })),
];

/** Where the robot asks for the slow key over the bumper, both drivers try all ways to use it. */
function waysOf(accuracy: Accuracy, robotId: string, pace: Pace): Accuracy[] {
  const robot = getRobot(robotId);
  if (!needsSlowKey(robot, robot.capacity, pace)) return [accuracy];
  return WAYS.map((overBumper) => ({ ...accuracy, overBumper }));
}

const drillJobs = (
  drills: readonly MeasuredCourse[],
  robotIds: readonly string[],
  paces: readonly Pace[],
  seeds: number,
): Job[] =>
  drills.flatMap(({ id: drill, runs: most = seeds }) =>
    paces.flatMap((pace) =>
      withoutRepeats(
        runs(robotIds, Math.min(seeds, most)).flatMap((run) =>
          waysOf(run.accuracy, run.robotId, pace).map((accuracy) => ({
            type: 'drill',
            drill,
            pace,
            team: run.seed % 4 < 2 ? 'blue' : 'red',
            ...run,
            accuracy,
          })),
        ),
      ),
    ),
  );

export async function main(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      seeds: { type: 'string', default: '16' },
      'drill-seeds': { type: 'string', default: '48' },
      paces: { type: 'string', default: PACES.join() },
      robots: { type: 'string', default: ROBOTS.map(({ id }) => id).join() },
      only: { type: 'string' },
      ...PART_OPTIONS,
      processes: { type: 'string', default: '4' },
      dry: { type: 'boolean', default: false },
    },
  });
  const robotIds = values.robots.split(',');
  const paces = PACES.filter((pace) => values.paces.split(',').includes(pace));
  const { only } = values;
  const matches = only === undefined || only === 'matches';
  const drills = COURSES.filter(
    ({ id, modeId }) =>
      only === undefined || only === 'drills' || only === modeId || id.startsWith(`${only}/`),
  );
  if (!matches && drills.length === 0) throw new Error(`There is no drill "${only}"`);
  if (paces.length === 0) throw new Error(`There is no robot speed "${values.paces}"`);
  const jobs = [
    ...(matches ? matchJobs(robotIds, Number(values.seeds)) : []),
    ...drillJobs(drills, robotIds, paces, Number(values['drill-seeds'])),
  ];
  const start = performance.now();
  const answers = await answersFor<Job, Answer>(jobs, values, (answer, progress) =>
    console.log(`${progress}  ${describe(answer)}`),
  );
  if (areKept(answers, values)) return;
  expectAll(jobs, answers);
  if (matches) await reportMatches(answers, robotIds, values.dry);
  if (drills.length > 0) await reportDrills(answers, { drills, robotIds, paces }, values.dry);
  console.log(`\n${((performance.now() - start) / 1000).toFixed(0)} seconds`);
}

async function reportMatches(
  answers: readonly Answer[],
  robotIds: readonly string[],
  dry: boolean,
): Promise<void> {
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
  console.log(`\n${table}`);
  if (dry) return;
  await writeJson(MATCHES_FILE, measured);
  fillDocuments(DOCUMENTS, table);
}

async function reportDrills(
  answers: readonly Answer[],
  {
    drills,
    robotIds,
    paces,
  }: {
    readonly drills: readonly MeasuredCourse[];
    readonly robotIds: readonly string[];
    readonly paces: readonly Pace[];
  },
  dry: boolean,
): Promise<void> {
  const known: Readonly<Record<string, Measured>> = drillData;
  const measured = Object.fromEntries(
    COURSES.map((course) => [
      course.id,
      Object.fromEntries(
        ROBOTS.map(({ id }) => [
          id,
          Object.fromEntries(
            PACES.map((pace) => [
              pace,
              drills.includes(course) && robotIds.includes(id) && paces.includes(pace)
                ? runsOf(answers, course.id, id, pace)
                : known[course.id]?.[id]?.[pace],
            ]),
          ),
        ]),
      ),
    ]),
  );
  for (const { id: drill } of drills) {
    for (const robotId of robotIds) {
      for (const pace of paces) {
        for (const [player, values] of Object.entries(measured[drill]![robotId]![pace]!)) {
          const sorted = [...values].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
          const list = sorted.map((value) => value ?? 'failed').join(' ');
          console.log(`${drill}, ${getRobot(robotId).name}, ${pace}, ${player}: ${list}`);
        }
      }
    }
  }
  if (!dry) await writeJson(DRILLS_FILE, measured);
}

function describe(answer: Answer): string {
  const { job } = answer;
  if ('allowed' in answer) {
    return `${job.robotId}: a pickup may miss by ${answer.allowed} mm`;
  }
  const { player, seed } = answer.job;
  const who = `${job.robotId}, ${player} ${seed}`;
  if ('value' in answer) {
    const { drill, team, pace } = answer.job;
    const value = answer.value === null ? 'failed' : answer.value.toFixed(2);
    return `${drill}, ${who}, ${pace}, ${team}: ${value}. ${answer.because}`;
  }
  const { points, trees, mishaps } = answer.match;
  const notes = Object.entries(mishaps).map(([name, times]) => `; ${times} x ${name}`);
  return `${who}: ${points} points, ${trees} trees${notes.join('')}`;
}
