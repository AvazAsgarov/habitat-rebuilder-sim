/** The picture beside the panel: the chosen robot, the plate to choose another, and a hint. */
import type { RobotDefinition } from '../../../robots/types';
import { walk } from '../../logic/walk';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { robotCards } from '../../parts/robot-choice';
import { turnHint } from '../../parts/turn-hint';

export function createStage(robots: readonly RobotDefinition[], choose: (robotId: string) => void) {
  let at = 0;
  const spoken = el('p', { class: 'only-spoken', role: 'status' });
  const cards = robotCards('home-robot', robots, choose, false);

  const step = (by: 1 | -1): void => {
    const next = robots[walk(at, by, robots.length)]!;
    const onCards = cards.cards.some((card) => card.contains(document.activeElement));
    choose(next.id);
    if (onCards) cards.cards[at]!.querySelector('input')!.focus();
    spoken.textContent = `${next.name}, ${at + 1} of ${robots.length}`;
  };
  const arrow = (side: 'left' | 'right', label: string, by: 1 | -1): HTMLElement => {
    const button = el('button', { type: 'button', 'aria-label': label }, icon(side));
    button.addEventListener('click', () => step(by));
    return button;
  };
  const plate = el(
    'div',
    { class: 'plate picker' },
    arrow('left', 'Previous robot', -1),
    el(
      'fieldset',
      { class: 'picker-cards' },
      el('legend', { class: 'only-spoken' }, 'Robot'),
      ...cards.cards,
    ),
    arrow('right', 'Next robot', 1),
  );
  const element = el(
    'section',
    { class: 'stage', 'aria-label': 'Chosen robot' },
    turnHint(),
    plate,
  );

  return {
    element,
    plate,
    /** Kept apart, because a screen reader skips what stands in a hidden box. */
    spoken,
    step,
    show(robot: RobotDefinition) {
      at = robots.indexOf(robot);
      spoken.textContent = '';
      cards.set(robot.id);
    },
  };
}
