/**
 * Plays every match of the films ahead, without a picture and several at the same time. It looks for
 * the matches that tell what the films want to tell, and it writes down when each take begins. So a
 * moment that never comes stops the work now and not after an hour of filming.
 * Usage: node tools/films/plan.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDING_PLANS, type BuildingPlan } from '../../src/control/bot';
import type { PlanRun } from '../../src/modes/lab';
import { runAll } from '../measure/pool';
import { sourceOf } from './source';
import { planned, Rehearsal, type Planned } from './stage/cues';
import { playLab } from './stage/lab';
import type { Game } from './stage/play';
import { SCENES } from './stage/scenes';
import { FPS, USUAL, type Take } from './stage/take';

export interface Plan {
  readonly source: string;
  readonly takes: Readonly<Record<string, Planned>>;
  /** Exposures of each take: the work that it makes. */
  readonly work: Readonly<Record<string, number>>;
  /** The matches of the strategy lab, for the take that shows its curves. */
  readonly lab: readonly PlanRun[];
}

/** Which moments a take needs. */
type Moments = Pick<Take, 'from' | 'seconds'>;
type Job =
  | { readonly type: 'lab'; readonly plan: BuildingPlan; readonly seed: number }
  | { readonly type: 'seek'; readonly game: Game }
  | {
      readonly type: 'moments';
      readonly game: Game;
      readonly takes: Readonly<Record<string, Moments>>;
    };
interface Answer {
  /** The question, word for word. */
  readonly job: string;
  readonly good?: boolean;
  readonly takes?: Plan['takes'];
  readonly run?: PlanRun;
}

const FOLDER = process.env.FILMS ?? 'dist-films';
const PROCESSES = Number(process.env.PROCESSES ?? 4);
/** After so many matches the film has to ask for something else. */
const SEEDS = 60;
/** Fields on which the lab compares its plans. More of them make no better picture. */
const LAB_FIELDS = [1, 2, 3, 4, 5, 6];

/** Matches that were played already with the same physics, rules and drivers. Nobody plays them twice. */
const MEMORY = join(FOLDER, 'matches.json');
interface Memory {
  readonly source: string;
  readonly answers: Record<string, Answer>;
}
const memory: Memory = { source: sourceOf('matches'), answers: {} };
function remember(): void {
  if (!existsSync(MEMORY)) return;
  const old = JSON.parse(readFileSync(MEMORY, 'utf8')) as Memory;
  if (old.source === memory.source) Object.assign(memory.answers, old.answers);
}
async function ask(jobs: readonly Job[]): Promise<Answer[]> {
  const names = jobs.map((job) => JSON.stringify(job));
  const open = jobs.filter((_, i) => !memory.answers[names[i]!]);
  let [done, said] = [0, Date.now()];
  await runAll<Job, Answer>(open, PROCESSES, (answer) => {
    memory.answers[answer.job] = answer;
    writeFileSync(MEMORY, JSON.stringify(memory));
    done += 1;
    if (Date.now() - said < 20_000) return;
    said = Date.now();
    console.log(`${done} of ${open.length} matches played`);
  });
  return names.map((name) => memory.answers[name]!);
}

/** The takes of each game. */
function games(): Map<Game, string[]> {
  const found = new Map<Game, string[]>();
  for (const [name, { game }] of Object.entries(SCENES)) {
    if ('robot' in game) found.set(game, [...(found.get(game) ?? []), name]);
  }
  return found;
}

/**
 * Each game with the first seed that brings what the film wants to tell. Most of the time that is
 * the seed that stands in games.ts, so it is tried alone before any other.
 */
async function choose(games: readonly Game[]): Promise<Map<Game, Game>> {
  const chosen = new Map(games.filter(({ seek }) => !seek).map((game) => [game, game]));
  for (let [from, many] = [0, 1]; chosen.size < games.length; from += many) {
    const open = games.filter((game) => !chosen.has(game));
    if (from > SEEDS) {
      const wishes = open.map(({ robot, seek }) => `${robot} ${JSON.stringify(seek)}`);
      throw new Error(`No match brings this: ${wishes.join(', ')}`);
    }
    if (from > 0) many = Math.ceil((1.5 * PROCESSES) / open.length);
    const tries = open.flatMap((game) =>
      Array.from({ length: many }, (_, i) => ({
        game,
        played: { ...game, seed: game.seed + from + i },
      })),
    );
    const answers = await ask(tries.map(({ played }) => ({ type: 'seek', game: played })));
    tries.forEach(({ game, played }, i) => {
      if (!answers[i]!.good || chosen.has(game)) return;
      chosen.set(game, played);
      console.log(`${game.robot}, ${JSON.stringify(game.seek)}: seed ${played.seed}`);
    });
  }
  return chosen;
}

export async function main(): Promise<void> {
  // Whoever changes something from now on needs a new plan.
  const source = sourceOf();
  mkdirSync(FOLDER, { recursive: true });
  remember();
  const found = games();
  const chosen = await choose([...found.keys()]);
  const jobs = [...found].map(([game, names]): Job => {
    const takes = names.map((name) => {
      const { from, seconds } = SCENES[name]!;
      return [name, { from, seconds }] as const;
    });
    return { type: 'moments', game: chosen.get(game)!, takes: Object.fromEntries(takes) };
  });
  const takes: Plan['takes'] = Object.assign({}, ...(await ask(jobs)).map(({ takes }) => takes));
  const work = Object.entries(SCENES).map(([name, { seconds, exposures = USUAL }]) => {
    const long = typeof seconds === 'number' ? seconds : takes[name]!.seconds;
    return [name, Math.round(long * FPS) * exposures] as const;
  });
  const fields = LAB_FIELDS.flatMap((seed) =>
    BUILDING_PLANS.map((plan): Job => ({ type: 'lab', plan, seed })),
  );
  const lab = (await ask(fields)).map(({ run }) => run!);
  const plan: Plan = { source, takes, work: Object.fromEntries(work), lab };
  writeFileSync(join(FOLDER, 'plan.json'), JSON.stringify(plan));
  for (const [name, { game, start, seconds }] of Object.entries(plan.takes))
    console.log(`${name}: seed ${game.seed}, from ${start.toFixed(2)}, ${seconds.toFixed(2)} s`);
}

async function answer(job: Job): Promise<Answer> {
  if (job.type === 'lab')
    return { job: JSON.stringify(job), run: await playLab(job.plan, job.seed) };
  const match = await Rehearsal.of(job.game);
  const name = JSON.stringify(job);
  try {
    if (job.type === 'seek') return { job: name, good: match.brings(job.game.seek!) };
    const takes = Object.entries(job.takes).map(
      ([name, moments]) => [name, planned(match, job.game, moments)] as const,
    );
    return { job: name, takes: Object.fromEntries(takes) };
  } finally {
    match.stop();
  }
}

export function work(): void {
  process.on('message', (job: Job) => {
    answer(job).then(
      (result) => process.send!(result),
      (error) => {
        console.error(JSON.stringify(job), error);
        process.exit(1);
      },
    );
  });
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}
