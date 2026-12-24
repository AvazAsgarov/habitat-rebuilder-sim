/** Shows the measured numbers as a Markdown table, and puts it into documents. */
import type { MatchAverage, RobotMeasurement } from '../../src/robots/measured';

export const START_MARK = '<!-- measured:start -->';
export const END_MARK = '<!-- measured:end -->';

const spread = ({ points, lowest, highest }: MatchAverage): string =>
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
];

export function markdownTable(
  measured: readonly RobotMeasurement[],
  nameOf: (robotId: string) => string,
): string {
  const line = (cells: readonly (string | number)[]): string => `| ${cells.join(' | ')} |`;
  return [
    line(['Measured', ...measured.map(({ robotId }) => nameOf(robotId))]),
    line(['---', ...measured.map(() => '---')]),
    ...ROWS.map(([title, show]) => line([title, ...measured.map(show)])),
  ].join('\n');
}

/** Replaces what stands between the two marks. A text without them stays as it is. */
export function fillIn(text: string, table: string): string {
  const [from, to] = [text.indexOf(START_MARK), text.indexOf(END_MARK)];
  if (from < 0 || to < from) return text;
  return `${text.slice(0, from + START_MARK.length)}\n\n${table}\n\n${text.slice(to)}`;
}
