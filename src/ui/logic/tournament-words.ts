/** What the page of a tournament says. All numbers come from its table. */
import {
  nextMatch,
  tableOf,
  type Lesson,
  type NextMatch,
  type Round,
  type TableRow,
  type Tournament,
} from '../../modes/tournament';
import { RULES, type PenaltyId } from '../../spec/rules';
import { ORDERS, type Advice } from './advice';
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

/** One thing to do better next time: whatever cost most in all matches so far. */
export function dayAdvice({ costliest, highest }: Lesson, isOver = false): Advice {
  if (costliest) {
    const { rule, points, matches } = costliest;
    const times = matches === 1 ? 'in one match' : `in ${matches} matches`;
    return {
      title: ORDERS[rule],
      text: `It cost you ${-points} points ${times}. ${RULES[rule].tip}`,
    };
  }
  return highest > 0
    ? {
        title: isOver ? 'No penalty all day' : 'No penalty so far',
        text: `${isOver ? 'Next time' : 'Now'} try for one more tree in every match.`,
      }
    : {
        title: 'Place one block first',
        text: `Flat in a container it counts ${RULES['S-BLOCK1'].points} points.`,
      };
}

/** Before the last match: the place so far, and how far away the teams next to it are. */
export function stakes(table: readonly TableRow[]): Advice {
  const own = ownRow(table);
  const isShared = table.some((row) => row !== own && row.place === own.place);
  const above = table.filter(({ sum }) => sum > own.sum).at(-1);
  const below = table.find(({ sum }) => sum < own.sum);
  const gap = (row: TableRow): string =>
    `${row.rival!.name} is ${formatPoints(Math.abs(row.sum - own.sum))} points`;
  const place = placeName(own.place);
  return {
    title: isShared ? `You share the ${place} place` : `You are ${place} now`,
    text: [above && `${gap(above)} ahead.`, below && `${gap(below)} behind.`]
      .filter(Boolean)
      .join(' '),
  };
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
        `Without the worst one your average would be ${formatPoints(without)}, not ${formatPoints(all)}.`,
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
export function trainingFor({ costliest }: Lesson, isCrew: boolean): string {
  if (isCrew) return 'free-practice';
  return costliest ? TRAINS[costliest.rule] : 'nursery-rush';
}
