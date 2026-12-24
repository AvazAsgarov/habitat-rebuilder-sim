/** What the result screen says about a score next to earlier ones. Honest and short. */
import type { SavedResult } from '../../progress/types';
import type { TreeValue } from '../../spec/rules';
import { formatPoints } from './format';
import { PACE_NAMES, withHelp } from './names';

/** Only matches that have all of this in common are compared. */
export interface Compared {
  readonly mode: string;
  readonly robot: string;
  readonly treeValue: TreeValue;
}

/** The score next to the best one before this match. */
export function compareWithBest(
  total: number,
  best: Pick<SavedResult, 'total' | 'level' | 'pace'> | null,
  { mode, robot, treeValue }: Compared,
): string {
  if (best === null) {
    return `Your first result in ${mode} with ${robot} at ${treeValue} points a tree.`;
  }
  const speed = PACE_NAMES[best.pace].toLowerCase();
  const old = `${formatPoints(best.total)} ${withHelp(best.level)} at ${speed} speed`;
  const gap = Math.abs(total - best.total);
  if (total > best.total) return `New best! ${gap} more than ${old}.`;
  if (total === best.total) return `The same as your best, ${old}.`;
  if (total < 0) return `Your best is still ${old}.`;
  return `${gap} below your best, ${old}.`;
}
