/** What the screens say about points of either team. */
import { mightDisqualify } from '../../rules';
import type { Team } from '../../spec/field';
import { RULES, wordsFor, type CrossedAt, type RuleId } from '../../spec/rules';
import { capital } from './format';

/** Whose robot it was. A single player reads "you", two friends share a screen and have colours. */
export type Whose = 'you' | 'bot' | Team;

/** Alone, above a score or beside a penalty. */
export const SIDE_NAMES: Record<Whose, string> = {
  you: 'You',
  bot: 'Bot',
  blue: 'Blue',
  red: 'Red',
};
const BEGINS: Record<Whose, string> = { ...SIDE_NAMES, bot: 'The bot' };
const OWN: Record<Whose, string> = {
  you: 'your',
  bot: 'the bot\u2019s',
  blue: 'Blue\u2019s',
  red: 'Red\u2019s',
};
const RIVAL: Record<Whose, Whose> = { you: 'bot', bot: 'you', blue: 'red', red: 'blue' };

export interface Sides {
  /** The player's. Between two friends the first one's. */
  readonly team: Team;
  readonly isFriends: boolean;
}

export const sideOf = (one: Team, { team, isFriends }: Sides): Whose =>
  isFriends ? one : one === team ? 'you' : 'bot';

/** "You win", but "the bot wins" and "Blue wins". */
export const does = (side: Whose, verb: string): string =>
  `${BEGINS[side]} ${verb}${side === 'you' ? '' : 's'}`;
/** The same in the middle of a sentence. */
export const midSentence = (side: Whose): string =>
  side === 'you' || side === 'bot' ? BEGINS[side].toLowerCase() : BEGINS[side];

export const leadTitle = (side: Whose): string => `${does(side, 'take')} the lead`;

/**
 * In a tournament the other robot belongs to a team with a name. All sentences here say "the bot",
 * and this puts the name in its place. Without a name the text stays as it is, and the robot
 * "Class Bot Plus" always does.
 */
export const withName = (text: string, name: string | null): string =>
  name ? text.replace(/(?<!Class )\b(the )?bot\b/gi, name) : text;

/** The reasons in the rules speak to the player. These say the same about somebody else. */
const REASONS: Partial<Record<RuleId, (side: Whose) => string>> = {
  'P-LOOSE': (side) => `A piece was left loose on ${OWN[side]} side.`,
  'P-CROSS': (side) => `${BEGINS[side]} drove over both tapes, onto ${OWN[RIVAL[side]]} side.`,
  'P-CARRY': (side) => `${BEGINS[side]} carried more than 3 pieces.`,
  'P-FIELD': (side) => `More than 3 loose pieces lie on ${OWN[side]} side.`,
  'P-HIT': (side) => `${BEGINS[side]} ran into ${OWN[RIVAL[side]]} robot or pushed it away.`,
  'P-HELD': (side) => `${BEGINS[side]} still held a piece at the end, outside the nursery.`,
};

/** Penalties of the final state come together at times, such as three pieces of one tree. */
const SEVERAL: Partial<Record<RuleId, (side: Whose) => string>> = {
  'P-LOOSE': (side) => `Pieces were left loose on ${OWN[side]} side.`,
  'P-HELD': (side) => `${BEGINS[side]} still held pieces at the end, outside the nursery.`,
  'P-WALL': () => 'Pieces touch the wall of their container.',
  'P-TREE': () => 'Pieces touch the other tree in the same container.',
};

const onOtherHalf = (side: Whose): string =>
  `${BEGINS[side]} drove onto ${OWN[RIVAL[side]]} half of the bumper.`;

const outOfNursery = (side: Whose): string =>
  `${BEGINS[side]} drove out of the nursery onto ${OWN[RIVAL[side]]} side.`;

/** Why a rule counted, in one sentence, also when it counted more than once. */
export const reasonFor = (rule: RuleId, side: Whose, count = 1, at: CrossedAt = {}): string => {
  if (at.onBumper && side !== 'you') return onOtherHalf(side);
  if (at.inLane && side !== 'you') return outOfNursery(side);
  return (
    (count > 1 && SEVERAL[rule]?.(side)) ||
    (side !== 'you' && REASONS[rule]?.(side)) ||
    wordsFor({ rule, ...at }).reason
  );
};

/** Why points came back: a mistake that was put right in time. */
const MENDED: Partial<Record<RuleId, string>> = {
  'P-LOOSE': 'A loose piece was cleared away.',
  'P-HELD': 'A piece slipped out of the hand.',
  'P-WALL': 'A piece no longer touches the wall of its container.',
  'P-TREE': 'Two trees no longer touch.',
};
export const gainReason = (rule: RuleId): string => MENDED[rule] ?? RULES[rule].reason;

/** Why somebody is in front who did nothing for it. */
export const gift = (side: Whose): string => `${BEGINS[RIVAL[side]]} lost points.`;

/**
 * What a card says when points are gone that were counted already, or at the end. Nothing for a loose
 * piece, which has its own counter on the display, and for a single first block.
 */
const LOSSES: Partial<Record<RuleId, string>> = {
  'S-BLOCK2': 'Second block lost',
  'P-WALL': 'A piece touches the wall',
  'P-TREE': 'Two trees touch',
  'P-HELD': RULES['P-HELD'].title,
  'P-FIELD': RULES['P-FIELD'].title,
};
export function lossTitle(rule: RuleId, side: Whose = 'you'): string | null {
  if (rule !== 'S-TREE') return LOSSES[rule] ?? null;
  return `${capital(OWN[side])} tree fell`;
}

/** Said when the same robot hits again. `count` is how often its team broke this rule. */
export const hitWarning = (rule: RuleId, count: number, side: Whose): string | null =>
  mightDisqualify({ rule, count })
    ? `A real referee might disqualify ${OWN[side]} team for this.`
    : null;
