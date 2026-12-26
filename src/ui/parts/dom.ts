/** The few helpers that build and update the page. */

type Attributes = Readonly<Record<string, string | number | boolean | undefined>>;
type Child = Node | string | null | undefined;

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

/** The up and down arrows walk through a column of buttons, as in a game menu. */
export function walkWithArrows(column: HTMLElement): void {
  column.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const buttons = [...column.querySelectorAll('button')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    event.preventDefault();
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  });
}

/** So long the keys have to be quiet before a button that came by surprise listens to them. */
const QUIET_MS = 1000;

const PRESSING = [' ', 'Enter'];
/** With them the focus walks from button to button. */
export const WALKING = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const;

/**
 * Whoever plays goes on pressing for a moment when the match stops, and two people for longer than
 * one. Those presses must not reach the buttons that have just appeared, and each of them makes the
 * page wait a little more.
 */
export function ignoreHeldKeys(
  screen: HTMLElement,
  others: readonly string[] = [],
): {
  arm(milliseconds: number): void;
  isArmed(): boolean;
} {
  let until = 0;
  let quiet = 0;
  const isArmed = (): boolean => performance.now() < until;
  screen.addEventListener(
    'keydown',
    (event) => {
      const presses = PRESSING.includes(event.key);
      if (!presses && !others.includes(event.key)) return;
      if (isArmed()) {
        if (!event.repeat) until = Math.max(until, performance.now() + quiet);
        event.stopPropagation();
        event.preventDefault();
      } else if (event.repeat && presses) {
        event.preventDefault();
      }
    },
    { capture: true },
  );
  return {
    isArmed,
    arm(milliseconds) {
      quiet = Math.min(milliseconds, QUIET_MS);
      until = performance.now() + milliseconds;
    },
  };
}
