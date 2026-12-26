/** "Ready" of one person: a button for the mouse, and the key that grips says the same. */
import { nameOf } from '../logic/key-names';
import type { Owner } from '../logic/key-zones';
import { el } from './dom';
import { icon } from './icons';
import { keycap } from './keycaps';

export function createReady() {
  const key = el('span', { class: 'ready-key' });
  const word = el('strong', {}, 'Ready?');
  const element = el('button', { type: 'button', class: 'ready', 'aria-pressed': 'false' });
  element.append(key, word, el('span', { class: 'ready-tick' }, icon('tick')));
  let isOn = false;
  return {
    element,
    isOn: () => isOn,
    /** `grip` is the code of the key. */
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
