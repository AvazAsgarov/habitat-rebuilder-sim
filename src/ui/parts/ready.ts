/** Two people say that they are ready, and then the match starts by itself. */
import { SIDES, type Side } from '../../control';
import { nameOf } from '../logic/key-names';
import type { Owner } from '../logic/key-zones';
import { el } from './dom';
import { icon } from './icons';
import { keycap } from './keycaps';

/** Long enough to see that both are ready. */
const START_MS = 450;

export function createBothReady(start: () => void) {
  const ready = { left: createReady(), right: createReady() };
  let starting = 0;

  const set = (side: Side, isReady: boolean): void => {
    clearTimeout(starting);
    ready[side].set(isReady);
    if (SIDES.every((one) => ready[one].isOn())) starting = window.setTimeout(start, START_MS);
  };
  const toggle = (side: Side): void => set(side, !ready[side].isOn());
  for (const side of SIDES) ready[side].element.addEventListener('click', () => toggle(side));

  return {
    left: ready.left.element,
    right: ready.right.element,
    toggle,
    /** Whoever changes something was not ready. */
    takeBack: (side: Side): void => set(side, false),
    /** Nobody is ready any more. */
    calm(): void {
      for (const side of SIDES) set(side, false);
    },
    /** `grip` is the code of the key. */
    show: (side: Side, owner: Owner, grip: string): void => ready[side].show(owner, grip),
  };
}

/** A button for the mouse. The key that grips says the same. */
function createReady() {
  const key = el('span', {});
  const word = el('strong', {}, 'Ready?');
  const element = el('button', { type: 'button', class: 'ready', 'aria-pressed': 'false' });
  element.append(key, word, el('span', { class: 'ready-tick' }, icon('tick')));
  let isOn = false;
  return {
    element,
    isOn: () => isOn,
    show(owner: Owner, grip: string): void {
      element.dataset.owner = owner;
      key.replaceChildren(keycap(nameOf(grip)));
    },
    set(on: boolean): void {
      isOn = on;
      element.setAttribute('aria-pressed', String(on));
      word.textContent = on ? 'Ready' : 'Ready?';
    },
  };
}
