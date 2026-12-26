/** Buttons that do one thing when somebody presses them. The main one of a screen is in sheet.ts. */
import { el, type Attributes, type Child } from './dom';
import { icon } from './icons';

/** `look`: its class, or all of its attributes, such as the name of a button that shows a picture. */
export function button(
  look: string | Attributes,
  act: () => void,
  ...content: readonly Child[]
): HTMLButtonElement {
  const attributes = typeof look === 'string' ? { class: look } : look;
  const element = el('button', { type: 'button', ...attributes }, ...content);
  element.addEventListener('click', () => act());
  return element;
}

/** Leads to another page. */
export const pageLink = (label: string, act: () => void): HTMLButtonElement =>
  button('page-link', act, label, icon('right'));

/**
 * For whatever stands beside a running match or a replay. The mouse must not take the focus along,
 * or the next Space would press this button instead of a claw.
 */
export function withoutFocus<T extends HTMLElement>(element: T): T {
  element.addEventListener('mousedown', (event) => event.preventDefault());
  return element;
}
