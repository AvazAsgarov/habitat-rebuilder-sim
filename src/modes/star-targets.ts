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

/** A driver can reach what it reached in so many of its runs. In the others something went wrong. */
const SHARE = 0.75;

/**
 * One star is what the learner reaches in three of four runs, three stars what the exact driver
 * reaches in three of four, and two stars lie halfway. All are rounded to the easier side of a step.
 * `ease` makes the first star easier: 1.5 gives half as much time again as the learner needs.
 */
export function targetsFrom(
  { expert, learner }: DrillRuns,
  better: Better,
  step: number,
  ease = 1,
): StarTargets {
  const worst = better === 'higher' ? -Infinity : Infinity;
  const sign = better === 'higher' ? 1 : -1;
  const reachedBy = (runs: DrillRuns['expert']): number => {
    const bestFirst = runs.map((run) => run ?? worst).sort((a, b) => sign * (b - a));
    return bestFirst[Math.ceil(SHARE * runs.length) - 1]!;
  };
  const [one, three] = [ease * reachedBy(learner), reachedBy(expert)];
  const easier = (value: number): number => {
    const steps = (sign * value) / step;
    return Number((sign * step * Math.floor(steps + 1e-9)).toFixed(3));
  };
  return [easier(one), easier((one + three) / 2), easier(three)];
}

export const starTargets =
  (drill: keyof typeof data, better: Better, step: number, ease?: number) =>
  ({ robotId, pace }: Driven): StarTargets =>
    targetsFrom((data[drill] as Measured)[robotId]![pace], better, step, ease);
