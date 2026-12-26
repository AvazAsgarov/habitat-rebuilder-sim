/** What happened in the matches with one plan. From this the page says why a plan earns more. */
import type { RuleId } from '../../spec/rules';
import type { PlanRun, Second } from './run-plan';

/** All numbers are for one match, on average. */
export interface Summary {
  readonly trees: number;
  /** Stacks that never got a cone. */
  readonly unfinished: number;
  /** Points, zero or negative. */
  readonly penalties: number;
  /** The rule that cost the most points, if any did. */
  readonly worstRule: RuleId | null;
}

export function summaryOf(runs: readonly PlanRun[]): Summary {
  const lasts = runs.map(({ seconds }) => seconds.at(-1)!);
  const average = (key: keyof Second): number =>
    lasts.reduce((sum, last) => sum + last[key], 0) / runs.length;
  return {
    trees: average('trees'),
    unfinished: average('unfinished'),
    penalties: average('penalties'),
    worstRule: worstRuleOf(runs),
  };
}

function worstRuleOf(runs: readonly PlanRun[]): RuleId | null {
  const costs = new Map<RuleId, number>();
  for (const { score, log } of runs.map(({ result }) => result)) {
    for (const { rule, points } of [...log, ...score.items]) {
      if (points < 0) costs.set(rule, (costs.get(rule) ?? 0) + points);
    }
  }
  const [worst] = [...costs].sort((a, b) => a[1] - b[1]);
  return worst?.[0] ?? null;
}
