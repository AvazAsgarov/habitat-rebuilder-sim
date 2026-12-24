/**
 * Plays every match of the films ahead, without a picture and several at the same time. It looks for
 * the matches that tell what the films want to tell, and it writes down when each take begins. So a
 * moment that never comes stops the work now and not after an hour of filming.
 * Usage: node tools/films/plan.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runAll } from '../measure/pool';
import { sourceOf } from './source';
import { planned, Rehearsal, type Planned } from './stage/cues';
import type { Game } from './stage/play';
import { SCENES } from './stage/scenes';
import { FPS, USUAL } from './stage/take';

export interface Plan {
  readonly source: string;
  readonly takes: Readonly<Record<string, Planned>>;
  /** Exposures of each take: the work that it makes. */
  readonly work: Readonly<Record<string, number>>;
}

type Job =
  | { readonly type: 'seek'; readonly index: number; readonly game: Game }
  | { readonly type: 'moments'; readonly game: Game; readonly takes: readonly string[] };
type Answer =
  | {
      readonly type: 'seek';
      readonly index: number;
      readonly game: Game;
      readonly good: boolean;
    }
  | { readonly type: 'moments'; readonly takes: Plan['takes'] };

const PROCESSES = Number(process.env.PROCESSES ?? 4);
/** After so many matches the film has to ask for something else. */
const SEEDS = 60;

/** The takes of each game. */
function games(): Map<Game, string[]> {
  const found = new Map<Game, string[]>();
  for (const [name, { game }] of Object.entries(SCENES)) {
    if (!('show' in game)) found.set(game, [...(found.get(game) ?? []), name]);
  }
  return found;
}

/**
 * Each game with the first seed that brings what the film wants to tell. Most of the time that is
 * the seed that stands in games.ts, so it is tried alone before any other.
 */
async function choose(games: readonly Game[]): Promise<Map<Game, Game>> {
  const chosen = new Map(games.map((game) => [game, game]));
  let open = games.filter(({ seek }) => seek);
  for (let from = 0, many = 1; open.length > 0; from += many, many = 2 * PROCESSES) {
    if (from > SEEDS) {
      const wishes = open.map(({ robot, seek }) => `${robot} ${JSON.stringify(seek)}`);
      throw new Error(`No match brings this: ${wishes.join(', ')}`);
    }
    const jobs = open.flatMap((game) =>
      Array.from({ length: many }, (_, i): Job => {
        const played = { ...game, seed: game.seed + from + i };
        return { type: 'seek', index: games.indexOf(game), game: played };
      }),
    );
    const good = (await runAll<Job, Answer>(jobs, PROCESSES, () => {}))
      .filter((answer) => answer.type === 'seek' && answer.good)
      .map((answer) => answer as Extract<Answer, { type: 'seek' }>)
      .sort((a, b) => a.game.seed - b.game.seed);
    for (const game of open) {
      const mine = good.filter(({ index }) => games[index] === game);
      const [first] = mine;
      const seeds = mine.map(({ game: { seed } }) => seed).join(' ') || 'none yet';
      console.log(`${game.robot}, ${JSON.stringify(game.seek)}: ${seeds}`);
      if (first) chosen.set(game, first.game);
    }
    open = open.filter(
      (game) => chosen.get(game) === game && !good.some(({ index }) => games[index] === game),
    );
  }
  return chosen;
}

export async function main(): Promise<void> {
  const found = games();
  const chosen = await choose([...found.keys()]);
  const jobs = [...found].map(([game, takes]): Job => ({
    type: 'moments',
    game: chosen.get(game)!,
    takes,
  }));
  const answers = await runAll<Job, Answer>(jobs, PROCESSES, () => {});
  const takes = Object.assign({}, ...answers.map((answer) => 'takes' in answer && answer.takes));
  const work = Object.entries(SCENES).map(([name, { seconds, exposures = USUAL }]) => {
    const long = typeof seconds === 'number' ? seconds : (takes as Plan['takes'])[name]!.seconds;
    return [name, Math.round(long * FPS) * exposures] as const;
  });
  const plan: Plan = { source: sourceOf(), takes, work: Object.fromEntries(work) };
  const folder = process.env.FILMS ?? 'dist-films';
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
  for (const [name, { game, start, seconds }] of Object.entries(plan.takes))
    console.log(`${name}: seed ${game.seed}, from ${start.toFixed(2)}, ${seconds.toFixed(2)} s`);
}

async function answer(job: Job): Promise<Answer> {
  const match = await Rehearsal.of(job.game);
  try {
    if (job.type === 'seek') return { ...job, good: match.brings(job.game.seek!) };
    const takes = job.takes.map((name) => [name, planned(match, job.game, SCENES[name]!)] as const);
    return { type: 'moments', takes: Object.fromEntries(takes) };
  } finally {
    match.stop();
  }
}

export function work(): void {
  process.on('message', (job: Job) => {
    answer(job).then(
      (result) => process.send!(result),
      (error) => {
        console.error(error);
        process.exit(1);
      },
    );
  });
  process.on('disconnect', () => process.exit());
  process.send!('ready');
}
