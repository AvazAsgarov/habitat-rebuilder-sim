/** What the result screen says about a score. Honest, short, and always with a next step. */
import type { SavedResult } from '../../progress/types';
import { RULES, type TreeValue } from '../../spec/rules';
import type { Bill } from './bill';
import { formatPoints } from './format';
import { withHelp } from './names';

/** Only matches that have all of this in common are compared. */
export interface Compared {
  readonly mode: string;
  readonly robot: string;
  readonly treeValue: TreeValue;
}

/** The score next to the best one before this match. */
export function compareWithBest(
  total: number,
  best: Pick<SavedResult, 'total' | 'level'> | null,
  { mode, robot, treeValue }: Compared,
): string {
  if (best === null) {
    return `Your first result in ${mode} with ${robot} and ${treeValue} points for a finished tree. Now you have a score to beat.`;
  }
  const old = `${formatPoints(best.total)} ${withHelp(best.level)}`;
  const gap = Math.abs(total - best.total);
  if (total > best.total) return `New best! ${gap} more than ${old}.`;
  if (total === best.total) return `The same as your best, ${old}.`;
  if (total < 0) return `A hard match. Every team has them. Your best is still ${old}.`;
  return `${gap} below your best, ${old}.`;
}

export interface NextStep {
  readonly title: string;
  readonly text: string;
}

/** One thing to try in the next match: the costliest mistake, or the next points to earn. */
export function nextStep(bill: Bill): NextStep {
  const { costliest, earned, total } = bill;
  if (costliest) {
    const without = `Without \u201c${costliest.rule.title}\u201d this match gives ${formatPoints(total - costliest.sum)}.`;
    return { title: 'Work on this first', text: `${without} ${costliest.rule.tip}` };
  }
  if (earned.length === 0) {
    return {
      title: 'Try this first',
      text: `Put one block in a container. That is already ${RULES['S-BLOCK1'].points} points.`,
    };
  }
  return { title: 'No penalties', text: 'A clean match. Now try to place one more piece.' };
}
