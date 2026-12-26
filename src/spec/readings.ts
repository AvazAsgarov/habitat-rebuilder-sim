/**
 * Where the official rules leave a question open, and what the simulator counts there. These are the
 * ones that change how somebody plays or which robot a team builds. All of them, with the reasons,
 * are in docs/competition/rule-interpretations.md.
 */
import { MAX_CARRIED, RULES, wordsFor, type CrossedAt, type RuleId, type TreeValue } from './rules';

export const OFFICIAL_PAGE = 'https://geniusolympiad.org/disciplines.html#item-1-6';
export const ALL_READINGS =
  'https://github.com/AvazAsgarov/habitat-rebuilder-sim/blob/main/docs/competition/rule-interpretations.md';

export type ReadingId =
  'tree' | 'stacking' | 'held' | 'shoved' | 'nursery' | 'push' | 'bumper' | 'total';

/** What a penalty is about. The same rule can be clear in one place and open in another. */
export interface Offence extends CrossedAt {
  readonly rule: RuleId;
  readonly byPush?: true;
}

export interface Reading {
  readonly id: ReadingId;
  /** Its row in docs/competition/rule-interpretations.md. */
  readonly row: number;
  readonly question: string;
  /** Goes on after "We count:". What a tree is worth is a setting. */
  readonly answer: string | ((treeValue: TreeValue) => string);
  readonly more: string;
  /** The penalty that a real referee might not give. */
  readonly offence?: Offence;
}

const cost = (rule: RuleId): number => -RULES[rule].points;

/** With the table of the official text. The poster leaves out the points for a tree that still stands. */
const TABLE = (['S-BLOCK1', 'S-BLOCK2', 'S-CONE', 'S-TREE'] as const)
  .map((id) => RULES[id].points)
  .reduce((sum, points) => sum + points);
const POSTER = TABLE - RULES['S-TREE'].points;

export const READINGS: readonly Reading[] = [
  {
    id: 'tree',
    row: 1,
    question: `Is a whole tree worth ${TABLE} points or ${POSTER}?`,
    answer: (treeValue) => `${treeValue}.`,
    more: 'You can change it in Settings.',
  },
  {
    id: 'stacking',
    row: 9,
    question: 'May a robot stack pieces in the nursery?',
    answer: `yes, up to ${MAX_CARRIED}.`,
    more: 'Ask the organisers before you build such a robot.',
  },
  {
    id: 'held',
    row: 13,
    question: 'Does a piece in the hand cost points at 0:00?',
    answer: `yes, ${cost('P-HELD')} for each.`,
    more: 'Only inside the nursery it is free.',
    offence: { rule: 'P-HELD' },
  },
  {
    id: 'shoved',
    row: 8,
    question: 'The other robot pushes pieces onto your side. Who pays?',
    answer: 'you do.',
    more: 'They are free only while your robot stands still.',
  },
  {
    id: 'nursery',
    row: 7,
    question: 'Do pieces left in the nursery cost points?',
    answer: 'no.',
    more: 'Only your own side has to be clean.',
  },
  {
    id: 'push',
    row: 25,
    question: 'Is it a hit when you push the other robot slowly?',
    answer: 'yes.',
    more: `It costs ${cost('P-HIT')} too. But you may push yourself free.`,
    offence: { rule: 'P-HIT', byPush: true },
  },
  {
    id: 'bumper',
    row: 40,
    question: 'The bumper has no tape. Where is the border?',
    answer: 'in line with the tapes.',
    more: `A wheel behind that line costs ${cost('P-CROSS')}.`,
    offence: { rule: 'P-CROSS', onBumper: true },
  },
  {
    id: 'total',
    row: 14,
    question: 'How do the scores of all your matches add up?',
    answer: 'each match by itself.',
    more: 'The organisers have not said it yet.',
  },
];

/** The reading that a penalty rests on. Null where the official text is clear. */
export const readingOf = ({ rule, onBumper, byPush }: Offence): Reading | null =>
  READINGS.find(
    ({ offence }) =>
      offence?.rule === rule && offence.onBumper === onBumper && offence.byPush === byPush,
  ) ?? null;

/** What to do instead, for the one who has just paid for it. */
export const adviceOf = ({ offence }: Reading): string => (offence ? wordsFor(offence).tip : '');
