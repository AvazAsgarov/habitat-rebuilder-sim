/** What the screens say about lost points of either team. */
import { mightDisqualify } from '../../rules';
import type { RuleId } from '../../spec/rules';

/** Whose robot it was, as the player sees it. */
export type Side = 'you' | 'bot';

/**
 * What a card says when points are gone that were counted already. Nothing for a loose piece, which
 * has its own counter on the display, and for a single first block.
 */
const LOSSES: Partial<Record<RuleId, string>> = {
  'S-TREE': 'Your tree fell',
  'S-BLOCK2': 'Second block lost',
  'P-WALL': 'A piece touches the wall',
  'P-TREE': 'Two trees touch',
};
export const lossTitle = (rule: RuleId): string | null => LOSSES[rule] ?? null;

/** Said when the same robot hits again. `count` is how often its team broke this rule. */
export function hitWarning(rule: RuleId, count: number, side: Side): string | null {
  if (!mightDisqualify({ rule, count })) return null;
  return `A real referee might disqualify ${side === 'you' ? 'your' : 'the bot\u2019s'} team for this.`;
}
