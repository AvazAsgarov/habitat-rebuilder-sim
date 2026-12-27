/** Which matches of the strategy lab the chart shows, and where its curves stand. */
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import { scaleFor, type Scale } from './scale';
import {
  curveOf,
  finished,
  firstField,
  middleRuns,
  sharedSeeds,
  type CurvePoint,
  type LabView,
} from '../../modes/lab';

/**
 * The line of each plan is one match: the one in the middle, and before there is one the match on
 * the first field, as far as it has been played. The shade shows how far all matches lie apart. While
 * the bot plays, every match draws along there. Afterwards only the fields count that every plan has
 * played to the end: the chart must not say anything else than the words below it. If it was stopped
 * before there was such a field, the chart keeps what it had.
 */
export function curvesOf({ matches, isRunning }: LabView): Map<BuildingPlan, CurvePoint[]> {
  const runs = finished(matches);
  const seeds = sharedSeeds(runs, BUILDING_PLANS);
  const middles = middleRuns(runs, BUILDING_PLANS);
  const shown =
    isRunning || seeds.length === 0
      ? matches
      : matches.filter(({ run, seed }) => run && seeds.includes(seed));
  return new Map(
    BUILDING_PLANS.map((plan) => {
      const own = shown.filter((match) => match.plan === plan);
      const line = middles.get(plan) ?? firstField(own);
      const all = own.map(({ seconds }) => seconds);
      return [plan, line ? curveOf(line.seconds, all) : []];
    }),
  );
}

/** The last second that every plan has reached, or null before the first one. */
export function lastSecond(
  curves: ReadonlyMap<BuildingPlan, readonly CurvePoint[]>,
): number | null {
  const last = Math.min(...[...curves.values()].map(({ length }) => length)) - 1;
  return last < 0 ? null : last;
}

/** Points that the chart shows at least: it should not begin with the first points that somebody lost. */
const LEAST_TOP = 600;
/** The room below zero goes down in these steps. */
const BELOW = 50;

/** Like any other scale, but a few lost points at the start take no more room than they need. */
export function chartScale(points: readonly number[]): Scale {
  const { step, to } = scaleFor([LEAST_TOP, ...points.filter((value) => value > 0)]);
  const from = BELOW * Math.floor(Math.min(0, ...points) / BELOW);
  return { from, to, step };
}
