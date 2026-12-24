/** What the screens call the two teams, and what they say about a penalty of either one. */
import { RULES, type PenaltyId, type RuleId } from '../../spec/rules';

/** Whose robot it was, as the player sees it. */
export type Side = 'you' | 'bot';

/** The rule texts speak to the team that broke the rule. For the bot they need other words. */
const BOT_REASONS: Record<PenaltyId, string> = {
  'P-WALL': 'One of its pieces touches the wall of the container.',
  'P-TREE': 'One of its pieces touches the other tree in the same container.',
  'P-LOOSE': 'A piece was left loose on its side.',
  'P-CROSS': 'It drove past the middle line.',
  'P-TOUCH': 'Its team had to touch the robot outside the Starting Plot.',
  'P-CARRY': 'It carried more than 3 pieces.',
  'P-FIELD': 'More than 3 loose pieces lie on its side.',
  'P-HIT': 'It ran into your robot or pushed it away.',
};

export const reasonOf = (rule: RuleId, side: Side): string =>
  (side === 'bot' && BOT_REASONS[rule as PenaltyId]) || RULES[rule].reason;

/** From this hit of one robot on, a real referee may see a plan behind it. */
const WARN_FROM_HIT = 2;

/** Said from the second hit on. The simulator cannot see what somebody meant to do. */
export function hitWarning(rule: RuleId, count: number, side: Side): string | null {
  if (rule !== 'P-HIT' || count < WARN_FROM_HIT) return null;
  return side === 'you'
    ? 'A real referee might disqualify your team for this.'
    : 'A real referee might disqualify its team for this.';
}
