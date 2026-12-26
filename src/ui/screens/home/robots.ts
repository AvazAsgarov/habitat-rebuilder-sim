/**
 * The page about the chosen robot: what speaks against it, three facts, the keys for a tree, and what
 * a team has to program itself. Compare has all numbers.
 */
import type { RobotDefinition } from '../../../robots/types';
import { LEVEL_NAMES, PACE_NAMES } from '../../logic/names';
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
/** Hard has no ready positions, and at Full speed the robot does not turn by itself. */
const WITHOUT_PROGRAM = `Try it without: with ${LEVEL_NAMES.hard} help you find every height yourself, and at ${PACE_NAMES.full} speed nothing turns you square.`;

export function createRobotPage({ measured }: UiData, compare: () => void) {
  const summary = el('p', {});
  const flaw = el('span', {});
  const facts = el('dl', { class: 'robot-facts' });
  const recipe = el('div', {});
  const link = (label: string, act: () => void): HTMLElement => {
    const button = el('button', { type: 'button', class: 'page-link' }, label, icon('right'));
    button.addEventListener('click', act);
    return button;
  };
  const program = el('h2', { tabindex: -1 }, 'What your team has to program');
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
    el(
      'div',
      { class: 'robot-real' },
      el('p', {}, 'A real robot is a little slower, and much of it is program.'),
      link('What your team has to program', () => {
        program.scrollIntoView({ block: 'start' });
        program.focus({ preventScroll: true });
      }),
      link('Compare the robots', compare),
    ),
    el('section', {}, el('h2', {}, 'How to build a tree'), recipe),
    el(
      'section',
      { class: 'to-program' },
      program,
      el(
        'p',
        {},
        'The robots here do this from the start. Yours does it when you have written the code.',
      ),
      el('ul', {}, ...TO_PROGRAM.map((text) => el('li', {}, text))),
      el('p', {}, WITHOUT_PROGRAM),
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
