/** Points and penalties. Every ID is explained in docs/competition/rules.md. */

export const MATCH_SECONDS = 180;
export const MAX_CARRIED = 3;
export const MAX_LOOSE = 3;
export const TREES_PER_CONTAINER = 2;
/** Two blocks and a cone. */
export const PIECES_PER_TREE = 3;

type ScoreRuleId = 'S-BLOCK1' | 'S-BLOCK2' | 'S-CONE' | 'S-TREE';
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
}

const rule = (id: RuleId, title: string, points: number, reason: string, tip = ''): RuleInfo => ({
  id,
  title,
  points,
  reason,
  tip,
});

export const RULES: Record<RuleId, RuleInfo> = {
  'S-BLOCK1': rule('S-BLOCK1', 'First block', 10, 'A block stands on the container floor.'),
  'S-BLOCK2': rule('S-BLOCK2', 'Second block', 30, 'A block stands on the first block.'),
  'S-CONE': rule('S-CONE', 'Cone', 50, 'A cone stands on two stacked blocks.'),
  'S-TREE': rule('S-TREE', 'Finished tree', 50, 'A whole tree is still standing.'),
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
    'Do not push pieces out of the nursery. Pick up loose ones before there are four.',
  ),
  'P-HIT': rule(
    'P-HIT',
    'Hitting the opponent',
    -100,
    'Your robot ran into the other robot or pushed it away.',
    'Slow down in the nursery and leave the other robot a way out.',
  ),
};

/** What each of them is charged for. Two loose pieces cost twice, two pieces too many in a hand once. */
export const COUNTED: Record<PenaltyId, 'each time' | 'each piece' | 'each touch'> = {
  // Readings 30 and 10: at a wall the pieces count, between two trees the pairs that touch.
  'P-WALL': 'each piece',
  'P-TREE': 'each touch',
  'P-LOOSE': 'each piece',
  'P-HELD': 'each piece',
  'P-CROSS': 'each time',
  'P-TOUCH': 'each time',
  'P-CARRY': 'each time',
  'P-FIELD': 'each time',
  'P-HIT': 'each time',
};

/** The bumper has no tape. It is the same foul with the same name, but the reason needs other words. */
const CROSSED_ON_BUMPER = rule(
  'P-CROSS',
  RULES['P-CROSS'].title,
  RULES['P-CROSS'].points,
  "Your robot drove onto the opponent's half of the bumper.",
  'Each team has one half of it. Drive to your own half before you go over.',
);
/** Beside the nursery there are no border tapes either, only the green one round the nursery. */
const CROSSED_IN_LANE = rule(
  'P-CROSS',
  RULES['P-CROSS'].title,
  RULES['P-CROSS'].points,
  "Your robot drove out of the nursery onto the opponent's side.",
  'You may touch the green tape there, but not the mat behind it. Leave on your own side.',
);

/** Where a crossing happened, if no border tapes lie there. */
export interface CrossedAt {
  readonly onBumper?: true;
  readonly inLane?: true;
}

/** The words for one penalty. */
export const wordsFor = ({
  rule,
  onBumper,
  inLane,
}: { readonly rule: RuleId } & CrossedAt): RuleInfo =>
  onBumper ? CROSSED_ON_BUMPER : inLane ? CROSSED_IN_LANE : RULES[rule];

/** The poster values a finished tree at 90, the rule text at 140 (reading 1). */
export type TreeValue = 140 | 90;
