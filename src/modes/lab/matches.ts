/** Everything that a comparison has played so far. The page shows it while it grows. */
import type { BuildingPlan } from '../../control/bot';
import type { LabChoice, PlanRun, Second } from './run-plan';

/** One match of a comparison, as far as it has been played. */
export interface LabMatch {
  readonly plan: BuildingPlan;
  readonly seed: number;
  readonly seconds: readonly Second[];
  /** Null while it is still being played. */
  readonly run: PlanRun | null;
}

export interface LabView {
  readonly choice: LabChoice;
  readonly matches: readonly LabMatch[];
  readonly isRunning: boolean;
  /** The physics could not play a match. */
  readonly hasFailed: boolean;
  /** Of each of these plans the match in the middle can be watched. */
  readonly watchable: readonly BuildingPlan[];
  /** Of each of these it soon can. */
  readonly coming: readonly BuildingPlan[];
}

export const finished = (matches: readonly LabMatch[]): PlanRun[] =>
  matches.flatMap(({ run }) => run ?? []);
