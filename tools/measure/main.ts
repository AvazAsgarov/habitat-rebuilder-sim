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
 *   --processes 3        matches at the same time (default 4)
 *   --dry                only show the numbers
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { EXPERT, LEARNER } from '../../src/control/autopilot';
import type { Pace } from '../../src/control/types';
import drillData from '../../src/modes/measured-drills.json';
import type { Measured } from '../../src/modes/star-targets';
import { COURSES, type MeasuredCourse } from '../../src/modes/testing/courses';
import { PACES } from '../../src/progress';
import { getRobot, ROBOTS } from '../../src/robots';
import { MEASURED } from '../../src/robots/measured';
import type { Answer, Job } from './jobs';
import { pickups } from './miss';
import { runAll } from './pool';
import { withoutRepeats } from './repeats';
import { matchesOf, measurementOf, runsOf } from './summary';
import { fillIn, markdownTable } from './table';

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
        skill: PLAYERS[player],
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

const drillJobs = (
  drills: readonly MeasuredCourse[],
  robotIds: readonly string[],
  paces: readonly Pace[],
  seeds: number,
): Job[] =>
  drills.flatMap(({ id: drill, runs: most = seeds }) =>
    paces.flatMap((pace) =>
      withoutRepeats(
        runs(robotIds, Math.min(seeds, most)).map((run) => ({
          type: 'drill',
          drill,
          pace,
          team: run.seed % 4 < 2 ? 'blue' : 'red',
          ...run,
        })),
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
  let done = 0;
  const answers = await runAll<Job, Answer>(jobs, Number(values.processes), (answer) => {
    done += 1;
    console.log(`${String(done).padStart(3)}/${jobs.length} ${describe(answer)}`);
  });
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
  for (const file of DOCUMENTS) {
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const filled = fillIn(text, table);
    if (filled !== text) writeFileSync(file, filled);
  }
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

/** In the format that the check of all files wants. */
async function writeJson(file: string, data: unknown): Promise<void> {
  const options = { ...(await resolveConfig(file)), filepath: file };
  writeFileSync(file, await format(JSON.stringify(data, null, 2), options));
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
