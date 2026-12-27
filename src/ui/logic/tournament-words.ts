/** What the page of a tournament says. All numbers come from its table. */
import {
  nextMatch,
  tableOf,
  type Cost,
  type Lesson,
  type NextMatch,
  type Round,
  type TableRow,
  type Tournament,
} from '../../modes/tournament';
import { RULES, type PenaltyId } from '../../spec/rules';
import { FIRST_BLOCK, ORDERS, type Advice } from './advice';
import { formatPoints } from './format';

/** "1st", "2nd", "3rd", "4th". There are never more than six teams. */
export const placeName = (place: number): string =>
  `${place}${['th', 'st', 'nd', 'rd'][place] ?? 'th'}`;

export type RoundEnding = 'Won' | 'Lost' | 'Draw';

export const endingOf = ({ points, rivalPoints }: NonNullable<Round['result']>): RoundEnding =>
  points > rivalPoints ? 'Won' : points < rivalPoints ? 'Lost' : 'Draw';

const ownRow = (table: readonly TableRow[]): TableRow => table.find(({ rival }) => !rival)!;

/** Several teams can share a place, also with the player. */
export function placeLine(table: readonly TableRow[]): string {
  const own = ownRow(table);
  const isShared = table.some((row) => row !== own && row.place === own.place);
  return `${isShared ? 'Shared ' : ''}${placeName(own.place)} of ${table.length}`;
}

type Place = Pick<NextMatch, 'index' | 'of'>;

export const isLast = ({ index, of }: Place): boolean => index + 1 === of;

/** Above the numbers that count down to the start, and above the table. */
export const matchName = (match: Place): string =>
  isLast(match) ? 'Last match' : `Match ${match.index + 1} of ${match.of}`;

/** On the home screen there is room for one small word: how far it is, and in the end the place. */
export function dayNote(day: Tournament): string {
  const next = nextMatch(day);
  if (!next) return placeName(ownRow(tableOf(day)).place);
  return isBegun(day) ? `${next.index + 1} of ${day.rounds.length}` : '';
}

/** Whoever wins most matches and still stands low wants to know why. */
export function winsLine(
  { rounds }: Pick<Tournament, 'rounds'>,
  table: readonly TableRow[],
): string {
  const wins = rounds.filter(({ result }) => result && endingOf(result) === 'Won').length;
  const isLow = ownRow(table).place > table.length / 2;
  // Spaces at which no line breaks keep "4 of 5" together in a narrow box.
  return isLow && wins > rounds.length / 2
    ? `You won ${wins}\u00a0of\u00a0${rounds.length}, but points decide, not wins.`
    : '';
}

/** Nobody can look at the pieces and try again in secret: the page says how often a match was left. */
export function leftLine({ rounds }: Pick<Tournament, 'rounds'>): string {
  const left = rounds.reduce((sum, { starts, result }) => sum + starts - (result ? 1 : 0), 0);
  if (left === 0) return '';
  const times = left === 1 ? 'once' : left === 2 ? 'twice' : `${left} times`;
  return `You left a match ${times}. Every new start has other pieces.`;
}

/** From the first start on nobody changes the robot or the number of players. */
export const isBegun = ({ rounds }: Pick<Tournament, 'rounds'>): boolean =>
  rounds.some(({ starts }) => starts > 0);

/** The penalty that cost at least as much as the next tree or the first block would bring. */
function mistakeOf({ costliest, highest }: Lesson, treeValue: number): Cost | null {
  const more = highest > 0 ? treeValue : RULES['S-BLOCK1'].points;
  return costliest && -costliest.points >= more ? costliest : null;
}

/** One thing to do better next time: whatever brings most after all matches so far. */
export function dayAdvice(lesson: Lesson, treeValue: number, isOver = false): Advice {
  const mistake = mistakeOf(lesson, treeValue);
  if (mistake) {
    const { rule, points, matches } = mistake;
    const times = matches === 1 ? 'in one match' : `in ${matches} matches`;
    return {
      title: ORDERS[rule],
      text: `It cost you ${-points} points ${times}. ${RULES[rule].tip}`,
    };
  }
  if (lesson.highest <= 0) return FIRST_BLOCK;
  const text = `Two blocks and a cone on top: ${treeValue} points.`;
  return isOver
    ? {
        title: 'Next time: one more tree',
        text: lesson.costliest ? text : `No penalty all day. ${text}`,
      }
    : { title: 'Build one more tree', text };
}

/** Before the last match: how far away the teams next to the player are. The table has the place. */
export function stakes(table: readonly TableRow[]): string {
  const own = ownRow(table);
  const above = table.filter(({ sum }) => sum > own.sum).at(-1);
  const below = table.find(({ sum }) => sum < own.sum);
  const gap = (row: TableRow): string =>
    `${row.rival!.name} is ${formatPoints(Math.abs(row.sum - own.sum))} points`;
  return [above && `${gap(above)} ahead.`, below && `${gap(below)} behind.`]
    .filter(Boolean)
    .join(' ');
}

/** How steady a player was. One bad match costs more than one good match brings. */
export function steadyLines({ lowest, highest, average, withoutWorst }: Lesson): string[] {
  if (lowest === highest) return [`Every match brought ${formatPoints(lowest)}.`];
  const range = `Your matches brought ${formatPoints(lowest)} to ${formatPoints(highest)}.`;
  const [all, without] = [average, withoutWorst].map(Math.round) as [number, number];
  return all === without
    ? [range]
    : [
        range,
        `Without your worst match the average would be ${formatPoints(without)}, not ${formatPoints(all)}.`,
      ];
}

/** Where to train against a penalty. A drill where there is one for it, else a match. */
const TRAINS: Readonly<Record<PenaltyId, string>> = {
  'P-WALL': 'precision',
  'P-TREE': 'precision',
  'P-LOOSE': 'last-seconds',
  'P-HELD': 'last-seconds',
  'P-FIELD': 'solo-match',
  'P-CROSS': 'ramp-run',
  'P-TOUCH': 'ramp-run',
  'P-CARRY': 'nursery-rush',
  'P-HIT': 'nursery-rush',
};

/** The mode that helps most now. Drills are for one person, so two people practise together. */
export function trainingFor(lesson: Lesson, treeValue: number, isCrew: boolean): string {
  if (isCrew) return 'free-practice';
  const mistake = mistakeOf(lesson, treeValue);
  return mistake ? TRAINS[mistake.rule] : 'nursery-rush';
}
