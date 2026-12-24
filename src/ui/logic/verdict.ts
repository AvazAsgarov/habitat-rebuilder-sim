/** What the result screen says about a score. Honest, short, and always with a next step. */
import { RULES } from '../../spec/rules';
import type { Bill } from './bill';
import { formatPoints } from './format';

/** The score next to the best one with the same robot before this match. */
export function compareWithBest(total: number, best: number | null): string {
  if (best === null) return 'Your first result with this robot. Now you have a score to beat.';
  const old = formatPoints(best);
  const gap = Math.abs(total - best);
  if (total > best) return `New best! ${gap} more than before.`;
  if (total === best) return `The same as your best, ${old}.`;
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
