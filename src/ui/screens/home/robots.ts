/** The robot page: how the chosen robot works, what it is good and bad at, and how it builds a tree. */
import type { RobotDefinition } from '../../../robots/types';
import { wayTo } from '../../logic/swipe';
import { choice } from '../../parts/choice';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { slideIn } from '../../parts/motion';
import { treeRecipe } from '../../parts/recipe';
import { LEVEL_NAMES } from '../../parts/settings';
import type { UiData } from '../../types';
import { startRow } from './start-row';
import type { HomeState } from './state';

export interface RobotPageActions {
  choose(robotId: string): void;
  compare(): void;
  start(): void;
}

export function createRobotPage({ robots }: UiData, actions: RobotPageActions) {
  const names = choice({
    name: 'page-robot',
    title: 'Robot',
    options: robots.map((robot) => ({ value: robot.id, label: robot.name })),
    onChoose: (robotId) => actions.choose(robotId),
  });
  names.element.classList.add('robot-names');
  const details = el('div', { class: 'robot-details' });
  const scroll = el('div', { class: 'scroll' }, names.element, details);
  const start = startRow(() => actions.start());
  let shown: RobotDefinition | null = null;

  return {
    element: el('div', { class: 'page-body' }, scroll, start.element),
    show({ settings, robot, mode }: HomeState) {
      names.set(robot.id);
      start.show(mode.title, `with ${LEVEL_NAMES[settings.level]} help`);
      const before = shown;
      shown = robot;
      details.replaceChildren(
        el('p', { class: 'robot-summary' }, robot.summary),
        facts(robot),
        el(
          'div',
          { class: 'robot-sides' },
          side('Strengths', 'plus', robot.strengths),
          side('Weaknesses', 'minus', robot.weaknesses),
        ),
        el('section', {}, el('h2', {}, 'How to build a tree'), treeRecipe(robot, settings.level)),
        compareButton(actions),
      );
      if (!before || before === robot) return;
      scroll.scrollTop = 0;
      slideIn(details, wayTo(robots.indexOf(before), robots.indexOf(robot), robots.length));
    },
    focus() {
      names.element.querySelector<HTMLElement>('input:checked')?.focus({ preventScroll: true });
    },
  };
}

const facts = ({ capacity, motors, servos }: RobotDefinition): HTMLElement => {
  const fact = (count: number, one: string, many: string): HTMLElement =>
    el('span', {}, el('strong', {}, String(count)), ` ${count === 1 ? one : many}`);
  return el(
    'p',
    { class: 'robot-facts' },
    fact(capacity, 'piece in one trip', 'pieces in one trip'),
    fact(motors, 'motor', 'motors'),
    fact(servos, 'servo', 'servos'),
  );
};

const side = (title: string, sign: 'plus' | 'minus', texts: readonly string[]): HTMLElement =>
  el(
    'section',
    { class: `side side-${sign}` },
    el('h2', {}, title),
    el('ul', {}, ...texts.map((text) => el('li', {}, icon(sign), el('span', {}, text)))),
  );

function compareButton(actions: RobotPageActions): HTMLElement {
  const button = el(
    'button',
    { type: 'button', class: 'link-button' },
    'Compare all robots',
    icon('arrowRight'),
  );
  button.addEventListener('click', () => actions.compare());
  return button;
}
