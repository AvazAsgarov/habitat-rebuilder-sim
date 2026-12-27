/** The few helpers that build and update the page. */
import { walk } from '../logic/walk';

export type Attributes = Readonly<Record<string, string | number | boolean | undefined>>;
export type Child = Node | string | null | undefined;

/** Creates an element. `true` sets an empty attribute; `false` and `undefined` leave it out. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Attributes = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== false) {
      element.setAttribute(name, value === true ? '' : String(value));
    }
  }
  element.append(...children.filter((child) => child !== null && child !== undefined));
  return element;
}

/** Turns markup written in this folder into an SVG element. Never pass player input. */
export function svg(markup: string): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = markup.trim();
  return holder.content.firstElementChild as SVGSVGElement;
}

/** Calls `write` only when the value differs from the last one, so the DOM is touched rarely. */
export function onChange<T>(write: (value: T) => void): (value: T) => void {
  let known = false;
  let last: T;
  return (value) => {
    if (known && Object.is(value, last)) return;
    known = true;
    last = value;
    write(value);
  };
}

/** Like `onChange`, for the text of a node. */
export const liveText = (node: Node): ((text: string) => void) =>
  onChange((text) => {
    node.textContent = text;
  });

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = (): boolean => calm.matches;

/**
 * While this page is shown, Tab goes round in it, and never out of it to the browser. A dialog in a page
 * that does the same has to be made first.
 */
export function keepTabIn(page: HTMLElement): void {
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.defaultPrevented || !page.checkVisibility()) return;
    const stops = [...page.querySelectorAll('button')].filter(
      (button) => button.tabIndex >= 0 && !button.disabled && button.checkVisibility(),
    );
    const at = stops.indexOf(document.activeElement as HTMLButtonElement);
    if (event.shiftKey ? at > 0 : at < stops.length - 1) return;
    event.preventDefault();
    stops.at(event.shiftKey ? -1 : 0)?.focus();
  });
}

/** It grows with the window and with the text size that the player has chosen. */
export const remInPixels = (): number =>
  parseFloat(getComputedStyle(document.documentElement).fontSize);

/** The up and down arrows walk through a column of buttons, as in a game menu. */
export function walkWithArrows(column: HTMLElement): void {
  column.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const buttons = [...column.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    buttons[walk(at, step, buttons.length)]?.focus();
  });
}
