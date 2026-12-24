/** What the result screen says about a score next to earlier ones. Honest and short. */
import type { Pace } from '../../control/types';
import type { SavedResult } from '../../progress/types';
import type { TreeValue } from '../../spec/rules';
import { formatPoints } from './format';
import { PACE_NAMES, withHelp } from './names';

/** Only matches that have all of this in common are compared. */
export interface Compared {
  readonly mode: string;
  readonly robot: string;
  readonly pace: Pace;
  readonly treeValue: TreeValue;
}

/** The score next to the best one before this match. */
export function compareWithBest(
  total: number,
  best: Pick<SavedResult, 'total' | 'level'> | null,
  { mode, robot, pace, treeValue }: Compared,
): string {
  const speed = `at ${PACE_NAMES[pace].toLowerCase()} speed`;
  if (best === null) {
    return `Your first result in ${mode} with ${robot} ${speed}, for ${treeValue} points a tree.`;
  }
  const old = `${formatPoints(best.total)} ${withHelp(best.level)}`;
  const gap = Math.abs(total - best.total);
  if (total > best.total) return `New best ${speed}! ${gap} more than ${old}.`;
  if (total === best.total) return `The same as your best ${speed}, ${old}.`;
  if (total < 0) return `Your best ${speed} is still ${old}.`;
  return `${gap} below your best ${speed}, ${old}.`;
}
