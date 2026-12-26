/** Points and penalties. Every ID is explained in docs/competition/rules.md. */

export const MATCH_SECONDS = 180;
export const MAX_CARRIED = 3;
export const MAX_LOOSE = 3;
export const TREES_PER_CONTAINER = 2;
/** Two blocks and a cone. */
export const PIECES_PER_TREE = 3;

export type ScoreRuleId = 'S-BLOCK1' | 'S-BLOCK2' | 'S-CONE' | 'S-TREE';
export type EndPenaltyId = 'P-WALL' | 'P-TREE' | 'P-LOOSE' | 'P-HELD';
export type PlayPenaltyId = 'P-CROSS' | 'P-TOUCH' | 'P-CARRY' | 'P-FIELD' | 'P-HIT';
export type PenaltyId = EndPenaltyId | PlayPenaltyId;
export type RuleId = ScoreRuleId | PenaltyId;

export interface RuleInfo {
  readonly id: RuleId;
  readonly title: string;
  readonly points: number;
  /** What happened, in one plain sentence. */
  readonly reason: string;
  /** What to do differently next time. Empty for points earned. */
  readonly tip: string;
  /** Set when the official text leaves it open whether this counts, and we had to decide. */
  readonly reading?: Reading;
}

/** A decision of ours. A real referee may see it another way. */
export interface Reading {
  /** The row in docs/competition/rule-interpretations.md. */
  readonly row: number;
  readonly note: string;
}

const rule = (
  id: RuleId,
  title: string,
  points: number,
  reason: string,
  tip = '',
  reading?: Reading,
): RuleInfo => ({
  id,
  title,
  points,
  reason,
  tip,
  ...(reading && { reading }),
});

export const RULES: Record<RuleId, RuleInfo> = {
  'S-BLOCK1': rule('S-BLOCK1', 'First block', 10, 'A block stands on the container floor.'),
  'S-BLOCK2': rule('S-BLOCK2', 'Second block', 30, 'A block stands on the first block.'),
  'S-CONE': rule('S-CONE', 'Cone', 50, 'A cone stands on two stacked blocks.'),
  'S-TREE': rule('S-TREE', 'Finished tree', 50, 'A whole tree is still standing.', '', {
    row: 1,
    note: 'The official text gives 140 points for a whole tree, the poster 90. Settings has both.',
  }),
  'P-WALL': rule(
    'P-WALL',
    'Touching the wall',
    -20,
    'A piece touches the wall of its container.',
    'Aim for about 3 cm of air between the piece and the wall.',
  ),
  'P-TREE': rule(
    'P-TREE',
    'Trees touching',
    -20,
    'A piece touches the other tree in the same container.',
    'Put the first tree near one end, about 3 cm from the wall. Then the second one has room.',
  ),
  'P-LOOSE': rule(
    'P-LOOSE',
    'Loose piece',
    -50,
    'A piece was left loose on your side.',
    'Stop collecting early enough to clean up your side before the end.',
  ),
  'P-HELD': rule(
    'P-HELD',
    'Still held at the end',
    -50,
    'Your robot still held a piece at the end, outside the nursery.',
    'Set it down in a container in time, or drive all the way back into the nursery.',
  ),
  'P-CROSS': rule(
    'P-CROSS',
    'Crossing the border',
    -50,
    "Your robot drove over both tapes, onto the opponent's side.",
    'You may touch both tapes, but not the mat behind them. Turn before the tapes.',
  ),
  'P-TOUCH': rule(
    'P-TOUCH',
    'Robot rescued',
    -50,
    'The team had to touch the robot outside its Starting Plot.',
    'Try to drive out first. Call for help only when nothing moves.',
  ),
  'P-CARRY': rule(
    'P-CARRY',
    'Too many pieces',
    -300,
    'Your robot carried more than 3 pieces.',
    'Three is the limit: count before you take the next one.',
  ),
  'P-FIELD': rule(
    'P-FIELD',
    'Too many loose pieces',
    -300,
    'More than 3 loose pieces lie on your side.',
    'Do not push pieces out of the nursery. Pick up strays before the fourth one.',
    { row: 18, note: 'The rules give no time. We count it once they lie there for a second.' },
  ),
  'P-HIT': rule(
    'P-HIT',
    'Hitting the opponent',
    -100,
    'Your robot ran into the other robot or pushed it away.',
    'Slow down in the nursery and leave the other robot a way out.',
    { row: 25, note: 'The rules only speak of lost control. We also count a push.' },
  ),
};

/** The bumper has no tape. A crossing there needs other words. */
const CROSSED_ON_BUMPER = rule(
  'P-CROSS',
  'Wrong half of the bumper',
  RULES['P-CROSS'].points,
  "Your robot drove onto the opponent's half of the bumper.",
  'Each team has one half of it. Drive to your own half before you go over.',
  { row: 40, note: 'The bumper has no tape: we split it in the middle.' },
);
/** The words for one penalty. */
export const wordsFor = ({ rule, onBumper }: { rule: RuleId; onBumper?: true }): RuleInfo =>
  onBumper ? CROSSED_ON_BUMPER : RULES[rule];

/** The poster values a finished tree at 90, the rule text at 140 (reading 1). */
export type TreeValue = 140 | 90;
