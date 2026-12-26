/** The compare page: every robot in one table, with what each number means. */
import { compareRobots, type ComparisonCell, type ComparisonRow } from '../../logic/comparison';
import { el } from '../../parts/dom';
import { robotCards } from '../../parts/robot-choice';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createCompare({ robots, measured }: UiData, choose: (robotId: string) => void) {
  const cards = robotCards('compare-robot', robots, choose, true);
  const heads = cards.cards.map((card) => el('th', { scope: 'col' }, card));
  const rows = compareRobots(robots, measured);

  const line = ({ title, text, cells }: ComparisonRow): HTMLElement =>
    el(
      'tr',
      {},
      el('th', { scope: 'row' }, el('strong', {}, title), text && el('p', {}, text)),
      ...cells.map(cellOf),
    );
  // Before all numbers: they are worth nothing if a robot like this is not allowed.
  const catches = el(
    'tr',
    { class: 'catch-row' },
    el('th', { scope: 'row' }, el('strong', {}, 'The catch')),
    ...robots.map((robot) => el('td', {}, robot.catch)),
  );
  const intro =
    measured.length > 0
      ? 'An automatic driver played the same matches with every robot, at full speed. A real robot is a little slower. Longer bars are better.'
      : 'Longer bars are better.';
  const table = el(
    'table',
    {},
    el('thead', {}, el('tr', {}, el('td', {}, el('p', {}, intro)), ...heads)),
    el('tbody', {}, catches, ...rows.map(line)),
  );

  return {
    element: el(
      'div',
      { class: 'page-body compare-page' },
      el(
        'div',
        { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'All robots compared' },
        table,
      ),
    ),
    show({ robot }: HomeState) {
      cards.set(robot.id);
      const at = robots.indexOf(robot);
      for (const row of table.rows) {
        [...row.cells].forEach((cell, index) =>
          cell.classList.toggle('is-chosen', row.cells.length > 1 && index === at + 1),
        );
      }
    },
  };
}

function cellOf(cell: ComparisonCell | null): HTMLElement {
  if (!cell) return el('td', { class: 'not-yet' }, 'Not measured');
  return el(
    'td',
    {},
    el(
      'p',
      { class: 'compare-value' },
      el('strong', {}, cell.text),
      cell.mark && el('b', { class: 'best-mark' }, cell.mark),
      cell.detail ? el('span', {}, cell.detail) : null,
    ),
    el('i', { class: 'compare-bar', style: `--share: ${cell.share}`, 'aria-hidden': 'true' }),
  );
}
