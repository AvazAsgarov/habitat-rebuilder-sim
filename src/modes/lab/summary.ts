/** What happened in the matches with one plan. From this the page says why a plan earns more. */
import type { PenaltyId } from '../../spec/rules';
import { middleOf } from './curves';
import type { PlanRun } from './run-plan';

/** Averages, so that all points together are the average result. */
export interface Summary {
  readonly trees: number;
  /** Stacks that never got a cone. */
  readonly unfinished: number;
  /** When the first tree stood, in seconds; null when most of these matches have none. */
  readonly firstTree: number | null;
  readonly points: {
    readonly trees: number;
    readonly blocks: number;
    /** Zero or negative. */
    readonly penalties: number;
  };
  /** The rule that cost the most points, if any did. */
  readonly worstRule: PenaltyId | null;
}

const averageOf = (numbers: readonly number[]): number =>
  numbers.reduce((sum, value) => sum + value, 0) / numbers.length;

export function summaryOf(runs: readonly PlanRun[]): Summary {
  const lasts = runs.map(({ seconds }) => seconds.at(-1)!);
  const average = (read: (run: PlanRun) => number): number => averageOf(runs.map(read));
  const treePoints = average(({ result }) => result.score.trees * result.treeValue);
  const firsts = runs.map(({ seconds }) => {
    const at = seconds.findIndex(({ trees }) => trees > 0);
    return at < 0 ? Infinity : at;
  });
  const firstTree = middleOf(firsts);
  return {
    trees: averageOf(lasts.map(({ trees }) => trees)),
    unfinished: averageOf(lasts.map(({ unfinished }) => unfinished)),
    firstTree: Number.isFinite(firstTree) ? firstTree : null,
    points: {
      trees: treePoints,
      blocks: average(({ result }) => result.score.earned) - treePoints,
      penalties: averageOf(lasts.map(({ penalties }) => penalties)),
    },
    worstRule: worstRuleOf(runs),
  };
}

function worstRuleOf(runs: readonly PlanRun[]): PenaltyId | null {
  const costs = new Map<PenaltyId, number>();
  for (const { score, log } of runs.map(({ result }) => result)) {
    for (const { rule, points } of [...log, ...score.items]) {
      if (points >= 0) continue;
      costs.set(rule as PenaltyId, (costs.get(rule as PenaltyId) ?? 0) + points);
    }
  }
  const [worst] = [...costs].sort((a, b) => a[1] - b[1]);
  return worst?.[0] ?? null;
}
