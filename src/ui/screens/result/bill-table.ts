/** How the scores came together: a column for each team, a row for each rule. */
import { TEAMS, type Team } from '../../../spec/field';
import { rowsOf, sumOf, whenOf, type Bill, type BillLine } from '../../logic/bill';
import { formatPoints } from '../../logic/format';
import { hitWarning, SIDE_NAMES, withName, type Whose } from '../../logic/team-words';
import { el } from '../../parts/dom';

/** True for an empty container as well as for a lonely cone or a tree still in the claw. */
const NOTHING =
  'Nothing counted. A tree starts with a block on the container floor, let go by the robot.';

export interface BillColumn {
  readonly bill: Bill;
  readonly team: Team;
  /** What the column is called. */
  readonly side: Whose;
}

/** The column of blue is on the left, as on the field and on the scoreboard. */
export function billTable(
  columns: readonly BillColumn[],
  matchSeconds: number | null,
  /** The name of the other team, in a tournament. */
  rival: string | null = null,
): HTMLElement {
  const isDuel = columns.length > 1;
  const inOrder = [...columns].sort(
    (one, other) => TEAMS.indexOf(one.team) - TEAMS.indexOf(other.team),
  );
  const bills = inOrder.map(({ bill }) => bill);
  const sides = inOrder.map(({ side }) => side);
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
          ...warnings.map((warning) => warning && note(withName(warning, rival))),
        ];
      }),
    );
  }

  return el(
    'table',
    { class: isDuel ? 'bill is-duel' : 'bill' },
    isDuel ? teamNames(inOrder, rival) : null,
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

const teamNames = (columns: readonly BillColumn[], rival: string | null): HTMLElement =>
  el(
    'thead',
    {},
    el(
      'tr',
      {},
      el('td', {}),
      ...columns.map(({ side, team }) =>
        el(
          'th',
          { scope: 'col' },
          el('span', { 'data-team': team }, withName(SIDE_NAMES[side], rival)),
        ),
      ),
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
