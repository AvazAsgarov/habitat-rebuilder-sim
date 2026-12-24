/** Movement that shows where something came from. Players who asked for less motion get none. */
import { reducedMotion } from './dom';

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/** Lets an element arrive from the right (1) or from the left (-1). */
export function slideIn(element: HTMLElement, from: 1 | -1, distance = '1.5rem'): void {
  if (reducedMotion()) return;
  for (const animation of element.getAnimations()) animation.cancel();
  element.animate(
    [
      { transform: `translateX(calc(${from} * ${distance}))`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: 280, easing: EASE },
  );
}
