/** What the screens say about lost points of either team. */
import { mightDisqualify } from '../../rules';
import { RULES, wordsFor, type RuleId } from '../../spec/rules';

/** Whose robot it was, as the player sees it. */
export type Side = 'you' | 'bot';

export const leadTitle = (side: Side): string =>
  side === 'you' ? 'You take the lead' : 'The bot takes the lead';

const both = (words: string): Record<Side, string> => ({ you: words, bot: words });

/** The reasons in the rules speak to the player. These say the same about the bot. */
const BOT_REASONS: Partial<Record<RuleId, string>> = {
  'P-LOOSE': 'A piece was left loose on the bot\u2019s side.',
  'P-CROSS': 'The bot drove over the tape, onto your side.',
  'P-CARRY': 'The bot carried more than 3 pieces.',
  'P-FIELD': 'More than 3 loose pieces lie on the bot\u2019s side.',
  'P-HIT': 'The bot ran into your robot or pushed it away.',
};

/** Penalties of the final state come together at times, such as three pieces of one tree. */
const SEVERAL: Partial<Record<RuleId, Record<Side, string>>> = {
  'P-LOOSE': {
    you: 'Pieces were left loose on your side.',
    bot: 'Pieces were left loose on the bot\u2019s side.',
  },
  'P-WALL': both('Pieces touch the wall of their container.'),
  'P-TREE': both('Pieces touch the other tree in the same container.'),
};

/** Of a crossing at the bumper. */
const ON_BUMPER: Record<Side, string> = {
  you: wordsFor({ rule: 'P-CROSS', onBumper: true }).reason,
  bot: 'The bot drove onto your half of the bumper.',
};

/** Why a rule counted, in one sentence, also when it counted more than once. */
export const reasonFor = (rule: RuleId, side: Side, count = 1, onBumper?: true): string =>
  (onBumper && ON_BUMPER[side]) ||
  (count > 1 && SEVERAL[rule]?.[side]) ||
  (side === 'bot' && BOT_REASONS[rule]) ||
  RULES[rule].reason;

/** Why points came back: a mistake that was put right in time. */
const MENDED: Partial<Record<RuleId, string>> = {
  'P-LOOSE': 'A loose piece was cleared away.',
  'P-WALL': 'A piece no longer touches the wall of its container.',
  'P-TREE': 'Two trees no longer touch.',
};
export const gainReason = (rule: RuleId): string => MENDED[rule] ?? RULES[rule].reason;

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
export const lossTitle = (rule: RuleId, side: Side = 'you'): string | null =>
  rule === 'S-TREE' && side === 'bot' ? 'The bot\u2019s tree fell' : (LOSSES[rule] ?? null);

/** Said when the same robot hits again. `count` is how often its team broke this rule. */
export function hitWarning(rule: RuleId, count: number, side: Side): string | null {
  if (!mightDisqualify({ rule, count })) return null;
  return `A real referee might disqualify ${side === 'you' ? 'your' : 'the bot\u2019s'} team for this.`;
}
