/**
 * The page about the chosen robot: what speaks against it, three facts, the keys for a tree, and what
 * a team has to program itself. Compare has all numbers.
 */
import type { RobotDefinition } from '../../../robots/types';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { treeRecipe } from '../../parts/recipe';
import type { UiData } from '../../types';
import type { HomeState } from './state';

/** What our program does from the first minute, the same for every robot. See src/control. */
const TO_PROGRAM = [
  'One key moves the hand to the right height.',
  'It drives straight and keeps its speed.',
  'It turns square to the bumper.',
  'It catches itself before it falls over.',
];

export function createRobotPage({ measured }: UiData, compare: () => void) {
  const summary = el('p', {});
  const flaw = el('span', {});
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
    el(
      'div',
      { class: 'robot-words' },
      summary,
      el('p', {}, el('strong', {}, 'The catch: '), flaw),
    ),
    facts,
    others,
    el('section', {}, el('h2', {}, 'How to build a tree'), recipe),
    el(
      'section',
      { class: 'to-program' },
      el('h2', {}, 'What your team has to program'),
      el(
        'p',
        {},
        'The robots here do this from the start. Yours does it when you have written the code.',
      ),
      el('ul', {}, ...TO_PROGRAM.map((text) => el('li', {}, text))),
      el('p', {}, 'A real robot is also a little slower.'),
    ),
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
      flaw.textContent = robot.catch;
      facts.replaceChildren(
        ...factsOf(robot).map(([number, name]) =>
          el('div', {}, el('dt', {}, name), el('dd', {}, number)),
        ),
      );
      recipe.replaceChildren(treeRecipe(robot, settings.level));
    },
  };
}
