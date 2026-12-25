/** The page about the chosen robot: three facts and the keys for a tree. Compare has all numbers. */
import type { RobotDefinition } from '../../../robots/types';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { treeRecipe } from '../../parts/recipe';
import type { UiData } from '../../types';
import type { HomeState } from './state';

export function createRobotPage({ measured }: UiData, compare: () => void) {
  const summary = el('p', { class: 'robot-summary' });
  const facts = el('dl', { class: 'robot-facts' });
  const recipe = el('div', {});
  const others = el(
    'button',
    { type: 'button', class: 'page-link' },
    'Compare the robots',
    icon('right'),
  );
  others.addEventListener('click', compare);
  const element = el(
    'div',
    { class: 'scroll robot-page' },
    summary,
    facts,
    others,
    el('section', {}, el('h2', {}, 'How to build a tree'), recipe),
  );

  function factsOf({ id, capacity, motors, servos }: RobotDefinition): [string, string][] {
    const time = measured.find(({ robotId }) => robotId === id)?.secondsPerTree;
    return [
      [String(capacity), capacity === 1 ? 'piece in one trip' : 'pieces in one trip'],
      ...(time ? [[`${Math.round(time)} s`, 'for a tree at full speed'] as [string, string]] : []),
      [String(motors + servos), 'motors and servos'],
    ];
  }

  return {
    element,
    show({ settings, robot }: HomeState) {
      if (summary.textContent !== robot.summary) element.scrollTop = 0;
      summary.textContent = robot.summary;
      facts.replaceChildren(
        ...factsOf(robot).map(([number, name]) =>
          el('div', {}, el('dt', {}, name), el('dd', {}, number)),
        ),
      );
      recipe.replaceChildren(treeRecipe(robot, settings.level));
    },
  };
}
