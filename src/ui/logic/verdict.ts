/** What the result screen says about a score next to earlier ones. Honest and short. */
import type { SavedResult } from '../../progress/types';
import { formatPoints } from './format';
import { speedName, withHelp } from './names';

/** A best that is not above 0 is nothing to celebrate: standing still would have been as good. */
export const isNewBest = (total: number, best: Pick<SavedResult, 'total'> | null): boolean =>
  best !== null && total > 0 && total > best.total;

/** After going back the score is practice, however high it is. */
export const practiceNote = (best: Pick<SavedResult, 'total'>): string =>
  `With rewinds it is practice. Your best stays ${formatPoints(best.total)}.`;

/** The score next to the best one before this match. */
export function compareWithBest(
  total: number,
  best: Pick<SavedResult, 'total' | 'level' | 'pace'>,
): string {
  const old = `${formatPoints(best.total)} ${withHelp(best.level)} at ${speedName(best.pace)}`;
  const gap = Math.abs(total - best.total);
  if (isNewBest(total, best)) return `New best! ${gap} more than ${old}.`;
  if (total > best.total) return `${gap} more than your best, ${old}.`;
  if (total === best.total) return `The same as your best, ${old}.`;
  if (total < 0) return `Your best is still ${old}.`;
  return `${gap} below your best, ${old}.`;
}
