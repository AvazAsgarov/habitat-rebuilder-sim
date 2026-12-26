/** Which matches of the strategy lab the chart shows, and where its curves stand. */
import { BUILDING_PLANS, type BuildingPlan } from '../../control/bot';
import { scaleFor, type Scale } from './scale';
import { curveOf, finished, sharedSeeds, type CurvePoint, type LabView } from '../../modes/lab';

/**
 * While the bot plays, every match draws along. Afterwards only the fields count that every plan has
 * played to the end: the chart must not say anything else than the words below it. If it was stopped
 * before there was such a field, the chart keeps what it had.
 */
export function curvesOf({ matches, isRunning }: LabView): Map<BuildingPlan, CurvePoint[]> {
  const seeds = sharedSeeds(finished(matches), BUILDING_PLANS);
  const shown =
    isRunning || seeds.length === 0
      ? matches
      : matches.filter(({ run, seed }) => run && seeds.includes(seed));
  return new Map(
    BUILDING_PLANS.map((plan) => {
      const own = shown.filter((match) => match.plan === plan);
      return [plan, curveOf(own.map(({ seconds }) => seconds))];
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
