/** A button that shows the key that does the same. */
import { el } from '../../parts/dom';
import { keycap } from '../../parts/keycaps';

export function keyButton(
  label: string | Node,
  key: string,
  act?: () => void,
  look = 'deck-button',
): HTMLButtonElement {
  const button = el('button', { type: 'button', class: look }, label, keycap(key));
  // The mouse must not take the focus along, or the next Space would press this button again.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  if (act) button.addEventListener('click', act);
  return button;
}

/** The one main action of a stage, with its key on the yellow lid. */
export function mainKeyButton(label: string | Node, key: string, act: () => void) {
  const lid = el('span', { class: 'lid' }, el('span', {}, label), keycap(key));
  const button = el('button', { type: 'button', class: 'main-button judge-main' }, lid);
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', act);
  return button;
}
