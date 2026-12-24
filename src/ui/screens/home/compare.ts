/** The compare page: every robot in one table, with what each number means. */
import { compareRobots, type ComparisonCell, type ComparisonRow } from '../../logic/comparison';
import { el } from '../../parts/dom';
import { robotCards } from '../../parts/robot-choice';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createCompare({ robots, measured }: UiData, choose: (robotId: string) => void) {
  const cards = robotCards('compare-robot', robots, choose);
  const heads = cards.cards.map((card) => el('th', { scope: 'col' }, card));
  const { performance, design } = compareRobots(robots, measured);

  const lines = (rows: readonly ComparisonRow[]): HTMLElement[] =>
    rows.map((row) =>
      el(
        'tr',
        {},
        el('th', { scope: 'row' }, el('strong', {}, row.title), el('p', {}, row.text)),
        ...row.cells.map(cellOf),
      ),
    );
  const intro =
    measured.length > 0
      ? 'The same automatic driver played 3-minute solo matches with every robot, on Easy help. Points are the average, with the worst and the best match next to it. A longer bar is better.'
      : 'An automatic driver will play the same matches with every robot. Its results will appear here. Until then, drive all of them yourself and compare your scores in My results.';
  const table = el(
    'table',
    {},
    el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('td', {}, el('h2', {}, 'Which robot fits your team?'), el('p', {}, intro)),
        ...heads,
      ),
    ),
    el('tbody', {}, ...lines(performance)),
    el(
      'tbody',
      {},
      el(
        'tr',
        { class: 'compare-group' },
        el(
          'th',
          { scope: 'rowgroup', colspan: robots.length + 1 },
          el('h2', {}, 'What it takes to build it'),
        ),
      ),
      ...lines(design),
    ),
  );

  return {
    element: el(
      'div',
      { class: 'page-body compare-page' },
      el(
        'div',
        { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': 'All robots compared' },
        table,
        el(
          'p',
          { class: 'compare-end' },
          'No single row decides. Ask your team what matters most to you: many points, few trips, or a robot that is easy to build and to drive.',
        ),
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
  if (!cell) return el('td', { class: 'not-yet' }, 'Not measured yet');
  return el(
    'td',
    {},
    el(
      'p',
      { class: 'compare-value' },
      el('strong', {}, cell.text),
      cell.best ? el('b', { class: 'best-mark' }, 'Best') : null,
      cell.detail ? el('span', {}, cell.detail) : null,
    ),
    el('i', { class: 'compare-bar', style: `--share: ${cell.share}`, 'aria-hidden': 'true' }),
  );
}
