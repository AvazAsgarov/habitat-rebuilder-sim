/** Shows the measured numbers as a Markdown table, and puts it into documents. */
import type { MatchAverage, RobotMeasurement } from '../../src/robots/measured';

/** Between these two marks in a document stands a table that a program has written. */
export const marksFor = (name: string) =>
  [`<!-- ${name}:start -->`, `<!-- ${name}:end -->`] as const;
export const [START_MARK, END_MARK] = marksFor('measured');

export const spread = ({ points, lowest, highest }: MatchAverage): string =>
  `**${points}** (${lowest} to ${highest})`;

const ROWS: readonly (readonly [string, (numbers: RobotMeasurement) => string | number])[] = [
  ['Points, exact driver', ({ expert }) => spread(expert)],
  ['Trees, exact driver', ({ expert }) => expert.trees],
  ['Points, learner', ({ learner }) => spread(learner)],
  ['Trees, learner', ({ learner }) => learner.trees],
  ['Seconds for one tree', ({ secondsPerTree }) => secondsPerTree],
  ['Trips for one tree', ({ tripsPerTree }) => tripsPerTree],
  ['Claw and arm keys for one tree', ({ keysPerTree }) => keysPerTree],
  ['How far the hand may miss a piece', ({ allowedMissMm }) => `${allowedMissMm} mm`],
  ['Matches with each driver', ({ matches }) => matches],
];

/** One column for each robot, one row for each number. */
export function tableOf<Numbers extends { readonly robotId: string }>(
  title: string,
  rows: readonly (readonly [string, (numbers: Numbers) => string | number])[],
  measured: readonly Numbers[],
  nameOf: (robotId: string) => string,
): string {
  const line = (cells: readonly (string | number)[]): string => `| ${cells.join(' | ')} |`;
  return [
    line([title, ...measured.map(({ robotId }) => nameOf(robotId))]),
    line(['---', ...measured.map(() => '---')]),
    ...rows.map(([name, show]) => line([name, ...measured.map(show)])),
  ].join('\n');
}

export const markdownTable = (
  measured: readonly RobotMeasurement[],
  nameOf: (robotId: string) => string,
): string => tableOf('Measured', ROWS, measured, nameOf);

/** Replaces what stands between the two marks. A text without them stays as it is. */
export function fillIn(text: string, table: string, [start, end] = marksFor('measured')): string {
  const [from, to] = [text.indexOf(start), text.indexOf(end)];
  if (from < 0 || to < from) return text;
  return `${text.slice(0, from + start.length)}\n\n${table}\n\n${text.slice(to)}`;
}
