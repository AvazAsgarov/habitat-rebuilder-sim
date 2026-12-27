/** Which plan was the best, and whether that was more than luck. */
import type { BuildingPlan } from '../../control/bot';
import { middleOf, totalOf } from './curves';
import type { PlanRun } from './run-plan';

/** Chance alone may not explain a win more often than this. */
const LUCK = 0.05;

export interface Standing {
  readonly plan: BuildingPlan;
  /** Points of the match in the middle. */
  readonly middle: number;
  /** In so many matches the best plan had more points than this one. */
  readonly beaten: number;
  /** In so many matches both had the same points. */
  readonly level: number;
  /** That is so often that luck does not explain it. */
  readonly isClearlyBeaten: boolean;
}

export interface Verdict {
  /** For each plan. Every one of them played on the same fields. */
  readonly matches: number;
  /** With fewer matches luck explains even a plan that always wins. */
  readonly isEnough: boolean;
  readonly best: Standing;
  /** The others, the better one in front. */
  readonly others: readonly Standing[];
}

/**
 * How likely one of two equal plans wins at least so many matches, when a coin decides each of them.
 * Nobody has said before which of the two it has to be, so luck has two chances.
 */
export function chanceOf(wins: number, matches: number): number {
  let ways = 1;
  let sum = 0;
  for (let lost = 0; lost <= matches - wins; lost++) {
    sum += ways;
    ways = (ways * (matches - lost)) / (lost + 1);
  }
  return Math.min(1, (2 * sum) / 2 ** matches);
}

/** The fields on which every one of these plans has been played to the end. */
export function sharedSeeds(runs: readonly PlanRun[], plans: readonly BuildingPlan[]): number[] {
  const seeds = [...new Set(runs.map(({ seed }) => seed))];
  return seeds.filter((seed) =>
    plans.every((plan) => runs.some((run) => run.plan === plan && run.seed === seed)),
  );
}

/** The matches with one plan on these fields. */
const runsOn = (seeds: readonly number[], plan: BuildingPlan, runs: readonly PlanRun[]) =>
  seeds.map((seed) => runs.find((run) => run.plan === plan && run.seed === seed)!);

/**
 * Of each plan the one match that the page shows and that can be watched. Only fields count that
 * every plan has played, so it is empty until there is one. It changes only when a match is over.
 */
export function middleRuns(
  runs: readonly PlanRun[],
  plans: readonly BuildingPlan[],
): ReadonlyMap<BuildingPlan, PlanRun> {
  const seeds = sharedSeeds(runs, plans);
  if (seeds.length === 0) return new Map();
  return new Map(plans.map((plan) => [plan, middleOf(runsOn(seeds, plan, runs))]));
}

/** At this second one plan had more points on so many fields that luck does not explain it. */
export function isClearlyAhead(
  runs: readonly PlanRun[],
  plans: readonly BuildingPlan[],
  { ahead, behind, at }: { ahead: BuildingPlan; behind: BuildingPlan; at: number },
): boolean {
  const seeds = sharedSeeds(runs, plans);
  const points = (plan: BuildingPlan): number[] =>
    runsOn(seeds, plan, runs).map(({ seconds }) => seconds[at]!.total);
  const others = points(behind);
  const won = points(ahead).filter((own, i) => own > others[i]!).length;
  return chanceOf(won, seeds.length) <= LUCK;
}

/** Null until every plan has played at least one match on the same field. */
export function verdictOn(
  runs: readonly PlanRun[],
  plans: readonly BuildingPlan[],
): Verdict | null {
  const seeds = sharedSeeds(runs, plans);
  if (seeds.length === 0) return null;
  const ranked = plans
    .map((plan) => ({ plan, own: runsOn(seeds, plan, runs) }))
    .map(({ plan, own }) => ({ plan, totals: own.map(totalOf), middle: totalOf(middleOf(own)) }))
    .sort((a, b) => b.middle - a.middle);
  const top = ranked[0]!.totals;
  const standings = ranked.map(({ plan, totals, middle }): Standing => {
    const beaten = totals.filter((points, i) => top[i]! > points).length;
    const level = totals.filter((points, i) => top[i] === points).length;
    const isClearlyBeaten = chanceOf(beaten, seeds.length) <= LUCK;
    return { plan, middle, beaten, level, isClearlyBeaten };
  });
  const [best, ...others] = standings;
  const isEnough = chanceOf(seeds.length, seeds.length) <= LUCK;
  return { matches: seeds.length, isEnough, best: best!, others };
}
