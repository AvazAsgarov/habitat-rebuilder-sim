/**
 * What earns the stars of a drill. `npm run measure` lets the automatic driver play every drill with
 * every robot at every robot speed, once aiming exactly and once like a learner, and writes down what
 * each run gave. A faster robot has harder targets: whoever only changes the speed earns nothing.
 */
import type { Pace } from '../control/types';
import type { Better } from '../progress/types';
import type { Driven, StarTargets } from './drill';
import data from './measured-drills.json' with { type: 'json' };

/** What the runs gave, in the unit of the drill. Null is a run that failed. */
export interface DrillRuns {
  readonly expert: readonly (number | null)[];
  readonly learner: readonly (number | null)[];
}

/** The runs of one drill, for every robot and every robot speed. */
export type Measured = Readonly<Record<string, Readonly<Record<Pace, DrillRuns>>>>;

/** How many of its runs a driver has to do this well in. In the others something may go wrong. */
const SHARES = {
  /** The first star is for everybody who has learned what the drill is about. */
  surely: 7 / 8,
  /** The exact driver has no bad days, but a block can get in its way. */
  exactly: 3 / 4,
  /** What a learner reaches this seldom is luck, or practice. */
  seldom: 1 / 4,
} as const;

/**
 * One star is what the learner reaches in seven of eight runs, three stars what the exact driver
 * reaches in three of four. Two stars lie halfway between the good runs of the learner, one in four,
 * and three stars. There is always a step between them, so luck does not earn the second star. All are
 * rounded to the easier side of a step. `ease` makes the first star easier: 1.5 gives half as much time
 * again as the learner needs.
 */
export function targetsFrom(
  { expert, learner }: DrillRuns,
  better: Better,
  step: number,
  ease = 1,
): StarTargets {
  const sign = better === 'higher' ? 1 : -1;
  /** The higher, the better, also for a time. */
  const inSteps = (value: number): number => Math.floor((sign * value) / step + 1e-9);
  const reachedIn = (share: number, runs: DrillRuns['expert'], by = 1): number => {
    const bestFirst = runs
      .map((run) => (run === null ? -Infinity : inSteps(by * run)))
      .sort((a, b) => b - a);
    return bestFirst[Math.ceil(share * runs.length) - 1]!;
  };
  const one = reachedIn(SHARES.surely, learner, ease);
  const good = reachedIn(SHARES.seldom, learner);
  const three = Math.max(reachedIn(SHARES.exactly, expert), good + 2);
  const two = Math.floor((good + three) / 2);
  const [first, second, third] = [one, two, three].map((steps) =>
    Number((sign * steps * step).toFixed(3)),
  );
  return [first!, second!, third!];
}

export const starTargets =
  (drill: keyof typeof data, better: Better, step: number, ease?: number) =>
  ({ robotId, pace }: Driven): StarTargets =>
    targetsFrom((data[drill] as Measured)[robotId]![pace], better, step, ease);
