/**
 * What earns the stars of a drill. `npm run measure` lets the automatic driver play every drill with
 * every robot, once aiming exactly and once like a learner, and writes down what each run gave.
 */
import type { Pace } from '../control/types';
import type { StarTargets } from './drill';
import data from './measured-drills.json';

/** What the runs gave, in the unit of the drill. Null is a run that failed. */
export interface DrillRuns {
  readonly expert: readonly (number | null)[];
  readonly learner: readonly (number | null)[];
}

type Better = 'higher' | 'lower';

/**
 * Easy starts with this pace, and three stars have to be possible there. Whoever has learned to drive
 * faster gets them sooner, and races the own best run.
 */
export const STAR_PACE: Pace = 'calm';
/** One star is what the learner reaches in so many of its runs. */
const LEARNER_SHARE = 0.75;

/**
 * One star is what the learner reaches in three of four runs, three stars what the exact driver
 * reaches in every run, and two stars lie halfway. All are rounded to the easier side of a step.
 */
export function targetsFrom(
  { expert, learner }: DrillRuns,
  better: Better,
  step: number,
): StarTargets {
  const worst = better === 'higher' ? -Infinity : Infinity;
  const sign = better === 'higher' ? 1 : -1;
  const bestFirst = (runs: DrillRuns['expert']): number[] =>
    runs.map((run) => run ?? worst).sort((a, b) => sign * (b - a));
  const one = bestFirst(learner)[Math.ceil(LEARNER_SHARE * learner.length) - 1]!;
  const three = bestFirst(expert).at(-1)!;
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
