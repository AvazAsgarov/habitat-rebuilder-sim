/** The free part of the picture: here the chosen robot stands, and here it can be swiped away. */
import type { RobotDefinition } from '../../../robots/types';
import { swipeStep, walk, wayTo } from '../../logic/swipe';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { slideIn } from '../../parts/motion';

/** The name follows the finger, but only half as far: it stays on its plate. */
const PULL = 0.5;

export function createStage(robots: readonly RobotDefinition[], choose: (robotId: string) => void) {
  let at = 0;
  const name = el('strong', {});
  const dots = robots.map(() => el('i', {}));
  const spoken = el('p', { class: 'only-spoken', role: 'status' });

  const step = (by: 1 | -1): void => {
    const next = robots[walk(at, by, robots.length)]!;
    choose(next.id);
    spoken.textContent = `${next.name}, ${at + 1} of ${robots.length}`;
  };
  const arrow = (side: 'left' | 'right', label: string, by: 1 | -1): HTMLElement => {
    const button = el('button', { type: 'button', 'aria-label': label }, icon(side));
    button.addEventListener('click', () => step(by));
    return button;
  };
  const plate = el(
    'div',
    { class: 'plate name-plate' },
    arrow('left', 'Previous robot', -1),
    el('p', { 'aria-hidden': 'true' }, name, el('span', { class: 'dots' }, ...dots)),
    arrow('right', 'Next robot', 1),
  );
  const element = el('section', { class: 'stage', 'aria-label': 'Chosen robot' }, plate);

  let drag: { readonly id: number; readonly x: number; readonly since: number } | null = null;
  const release = (distance: number): void => {
    name.style.translate = '';
    element.classList.remove('is-dragged');
    const by = drag ? swipeStep(distance, performance.now() - drag.since) : 0;
    drag = null;
    if (by !== 0) step(by);
  };
  element.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0 || (event.target as Element).closest('button')) return;
    drag = { id: event.pointerId, x: event.clientX, since: performance.now() };
    element.setPointerCapture(event.pointerId);
    element.classList.add('is-dragged');
  });
  element.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    name.style.translate = `${(event.clientX - drag.x) * PULL}px`;
  });
  element.addEventListener('pointerup', (event) => {
    if (drag?.id === event.pointerId) release(event.clientX - drag.x);
  });
  element.addEventListener('pointercancel', () => release(0));

  return {
    element,
    /** Kept apart, because a screen reader skips what stands in a hidden box. */
    spoken,
    step,
    show(robot: RobotDefinition) {
      const next = robots.indexOf(robot);
      if (next !== at) slideIn(name, wayTo(at, next, robots.length), '5rem');
      at = next;
      spoken.textContent = '';
      name.textContent = robot.name;
      dots.forEach((dot, index) => dot.classList.toggle('is-here', index === at));
    },
  };
}
