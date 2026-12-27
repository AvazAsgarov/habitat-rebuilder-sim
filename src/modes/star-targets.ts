/**
 * What earns the stars of a drill. `npm run measure` lets the automatic driver play every drill with
 * every robot at every robot speed, once aiming exactly and once like a learner, and writes down what
 * each run gave. Where there are several ways over the bumper, the best of those counts on which nobody
 * lost the load. So a faster robot has harder targets. The tests list the few that are easier.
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

/** Undefined for a new drill or a new robot, until `npm run measure` has played it. */
export function runsOf(course: string, { robotId, pace }: Driven): DrillRuns | undefined {
  const robots: Readonly<Record<string, Partial<Measured[string]>>> | undefined =
    data[course as keyof typeof data];
  return robots?.[robotId]?.[pace];
}

const NOT_MEASURED: StarTargets = [NaN, NaN, NaN];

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
 * reaches in three of four: nobody is asked for more than that. Two stars lie halfway between the good
 * runs of the learner, one in four, and three stars, and always a step below three. All are rounded to
 * the easier side of a step. `ease` makes the first star easier: 1.5 gives half as much time again as
 * the learner needs.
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
  const three = reachedIn(SHARES.exactly, expert);
  const good = reachedIn(SHARES.seldom, learner);
  const two = Math.min(Math.floor((good + three) / 2), three - 1);
  const one = Math.min(reachedIn(SHARES.surely, learner, ease), two - 1);
  const [first, second, third] = [one, two, three].map((steps) =>
    Number((sign * steps * step).toFixed(3)),
  );
  return [first!, second!, third!];
}

/** Without measured runs a drill can be played, but not a single star can be earned. */
export const starTargets =
  (drill: string, better: Better, step: number, ease?: number) =>
  (driven: Driven): StarTargets => {
    const runs = runsOf(drill, driven);
    return runs ? targetsFrom(runs, better, step, ease) : NOT_MEASURED;
  };
