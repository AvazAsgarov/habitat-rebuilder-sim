/** How the scores came together: a column for each team, a row for each rule. */
import { rowsOf, sumOf, whenOf, type Bill, type BillLine } from '../../logic/bill';
import { formatPoints } from '../../logic/format';
import { hitWarning, SIDE_NAMES, type Side } from '../../logic/team-words';
import { el } from '../../parts/dom';

/** True for an empty container as well as for a lonely cone or a tree still in the claw. */
const NOTHING =
  'Nothing counted. A tree starts with a block on the container floor, let go by the robot.';

/** The player's bill comes first, then the other one if there is one. `sides` says whose they are. */
export function billTable(
  bills: readonly Bill[],
  matchSeconds: number | null,
  sides: readonly Side[] = ['you'],
): HTMLElement {
  const isDuel = bills.length > 1;
  const note = (text: string): HTMLElement =>
    el('tr', { class: 'bill-note' }, el('td', { colspan: 1 + bills.length }, text));

  function part(
    title: string,
    linesOf: (bill: Bill) => readonly BillLine[],
    when: (line: BillLine) => string = () => '',
  ): HTMLElement | null {
    const parts = bills.map(linesOf);
    const rows = rowsOf(parts);
    if (rows.length === 0) return null;
    return el(
      'tbody',
      {},
      sumRow(title, parts.map(sumOf)),
      ...rows.flatMap(({ rule, lines }) => {
        // The bot needs no advice. Two friends read the same line, so it says whose time it is.
        const told = lines.flatMap((line, at) =>
          line?.tip && sides[at] !== 'bot' ? [{ line, side: sides[at]! }] : [],
        );
        const times = told.map(({ line, side }) => {
          const time = when(line);
          return time && side !== 'you' ? `${SIDE_NAMES[side]}: ${time}` : time;
        });
        const warnings = lines.map((line, at) =>
          line && sides[at] !== 'you' ? hitWarning(rule.id, line.count, sides[at]!) : null,
        );
        return [
          el('tr', {}, el('th', { scope: 'row' }, rule.title), ...lines.map(lineCell)),
          told[0] ? note(times.join('') + told[0].line.tip) : null,
          ...warnings.map((warning) => warning && note(warning)),
        ];
      }),
    );
  }

  return el(
    'table',
    { class: isDuel ? 'bill is-duel' : 'bill' },
    isDuel ? teamNames(sides) : null,
    part('Points', ({ earned }) => earned) ??
      el(
        'tbody',
        {},
        sumRow(
          'Points',
          bills.map(() => 0),
        ),
        note(NOTHING),
      ),
    part('Penalties at the end', ({ end }) => end),
    part(
      'Penalties during the match',
      ({ play }) => play,
      (line) => whenOf(line, matchSeconds),
    ),
    el(
      'tfoot',
      {},
      sumRow(
        'Total',
        bills.map(({ total }) => total),
      ),
    ),
  );
}

const teamNames = (sides: readonly Side[]): HTMLElement =>
  el(
    'thead',
    {},
    el(
      'tr',
      {},
      el('td', {}),
      ...sides.map((side) => el('th', { scope: 'col' }, el('span', {}, SIDE_NAMES[side]))),
    ),
  );

const sumRow = (title: string, sums: readonly number[]): HTMLElement =>
  el(
    'tr',
    { class: 'bill-head' },
    el('th', { scope: 'row' }, title),
    ...sums.map((sum) => el('td', {}, points(sum))),
  );

const lineCell = (line: BillLine | null): HTMLElement =>
  line === null
    ? el('td', { class: 'is-none' }, '0')
    : el('td', {}, el('span', { class: 'bill-count' }, countOf(line)), ' ', points(line.sum));

const countOf = ({ count, each }: BillLine): string =>
  each === null ? `${count}` : `${count} \u00d7 ${formatPoints(each)}`;

const points = (sum: number): HTMLElement =>
  el('b', { class: sum < 0 ? 'bill-sum is-loss' : 'bill-sum' }, formatPoints(sum));
