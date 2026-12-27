/** Which plan was the best, and whether that was more than luck. */
import type { BuildingPlan } from '../../control/bot';
import { middleOf } from './curves';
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

/** Null until every plan has played at least one match on the same field. */
export function verdictOn(
  runs: readonly PlanRun[],
  plans: readonly BuildingPlan[],
): Verdict | null {
  const seeds = sharedSeeds(runs, plans);
  if (seeds.length === 0) return null;
  const totals = (plan: BuildingPlan): number[] =>
    seeds.map(
      (seed) => runs.find((run) => run.plan === plan && run.seed === seed)!.result.score.total,
    );
  const ranked = plans
    .map((plan) => ({ plan, totals: totals(plan) }))
    .map((one) => ({ ...one, middle: middleOf(one.totals) }))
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
