/**
 * What earns the stars of a drill. `npm run measure` lets the automatic driver play every drill with
 * every robot, once aiming exactly and once like a learner, and writes down what each run gave.
 */
import type { Pace } from '../control/types';
import type { Better } from '../progress/types';
import type { StarTargets } from './drill';
import data from './measured-drills.json' with { type: 'json' };

/** What the runs gave, in the unit of the drill. Null is a run that failed. */
export interface DrillRuns {
  readonly expert: readonly (number | null)[];
  readonly learner: readonly (number | null)[];
}

/**
 * Easy starts with this pace, and three stars have to be possible there. Whoever has learned to drive
 * faster gets them sooner, and races the own best run.
 */
export const STAR_PACE: Pace = 'calm';
/** A driver can reach what it reached in so many of its runs. In the others something went wrong. */
const SHARE = 0.75;

/**
 * One star is what the learner reaches in three of four runs, three stars what the exact driver
 * reaches in three of four, and two stars lie halfway. All are rounded to the easier side of a step.
 */
export function targetsFrom(
  { expert, learner }: DrillRuns,
  better: Better,
  step: number,
): StarTargets {
  const worst = better === 'higher' ? -Infinity : Infinity;
  const sign = better === 'higher' ? 1 : -1;
  const reachedBy = (runs: DrillRuns['expert']): number => {
    const bestFirst = runs.map((run) => run ?? worst).sort((a, b) => sign * (b - a));
    return bestFirst[Math.ceil(SHARE * runs.length) - 1]!;
  };
  const [one, three] = [reachedBy(learner), reachedBy(expert)];
  const easier = (value: number): number => {
    const steps = (sign * value) / step;
    return Number((sign * step * Math.floor(steps + 1e-9)).toFixed(3));
  };
  return [easier(one), easier((one + three) / 2), easier(three)];
}

export const starTargets =
  (drill: keyof typeof data, better: Better, step: number) =>
  (robotId: string): StarTargets =>
    targetsFrom((data[drill] as Readonly<Record<string, DrillRuns>>)[robotId]!, better, step);
