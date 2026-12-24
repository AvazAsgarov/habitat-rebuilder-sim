/** The page about the chosen robot: its numbers next to the best of the others, and the keys for a tree. */
import { compareRobots } from '../../logic/comparison';
import { el } from '../../parts/dom';
import { treeRecipe } from '../../parts/recipe';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createRobotPage({ robots, measured }: UiData) {
  const { profile } = compareRobots(robots, measured);
  const summary = el('p', { class: 'robot-summary' });
  const gauges = el('dl', { class: 'gauges' });
  const recipe = el('div', {});
  const element = el(
    'div',
    { class: 'scroll robot-page' },
    summary,
    gauges,
    el('p', { class: 'gauges-note' }, 'Yellow: best of all robots'),
    el('section', {}, el('h2', {}, 'How to build a tree'), recipe),
  );
  return {
    element,
    show({ settings, robot }: HomeState) {
      const at = robots.indexOf(robot);
      if (summary.textContent !== robot.summary) element.scrollTop = 0;
      summary.textContent = robot.summary;
      gauges.replaceChildren(
        ...profile.flatMap(({ title, cells }) => {
          const cell = cells[at];
          if (!cell) return [];
          return el(
            'div',
            {},
            el('dt', {}, title),
            el(
              'dd',
              {},
              el('i', { class: 'compare-bar', style: `--share: ${cell.share}` }),
              el('strong', { class: cell.best && 'is-best' }, cell.text),
            ),
          );
        }),
      );
      recipe.replaceChildren(treeRecipe(robot, settings.level));
    },
  };
}
