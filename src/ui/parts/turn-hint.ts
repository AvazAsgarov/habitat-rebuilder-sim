/** Says once that the picture can be turned. It leaves after the first drag or the first zoom. */
import { isKnown, markKnown } from '../../progress';
import { el } from './dom';
import { icon } from './icons';

/** Pixels. A click with a restless hand moves less. */
const DRAGGED = 40;

export function turnHint(): HTMLElement | null {
  if (isKnown('turn-picture')) return null;
  const hint = el('p', { class: 'turn-hint' }, icon('turn'), 'Drag to turn, scroll to zoom');
  let way = 0;
  const follow = (event: PointerEvent | WheelEvent): void => {
    if (!(event.target instanceof HTMLCanvasElement)) return;
    if (event.type === 'pointermove') {
      if (event.buttons === 0) return;
      way += Math.abs(event.movementX) + Math.abs(event.movementY);
      if (way < DRAGGED) return;
    }
    markKnown('turn-picture');
    hint.remove();
    window.removeEventListener('pointermove', follow);
    window.removeEventListener('wheel', follow);
  };
  window.addEventListener('pointermove', follow);
  window.addEventListener('wheel', follow, { passive: true });
  return hint;
}
