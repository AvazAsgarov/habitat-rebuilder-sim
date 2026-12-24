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

/**
 * Space grips and Enter is close by: a key that is still going down when the match stops must not
 * press the button that has just received the focus.
 */
export function ignoreHeldKeys(screen: HTMLElement): {
  arm(milliseconds: number): void;
  isArmed(): boolean;
} {
  let until = 0;
  const isArmed = (): boolean => performance.now() < until;
  screen.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (event.repeat || isArmed()) event.preventDefault();
    },
    { capture: true },
  );
  return {
    isArmed,
    arm(milliseconds) {
      until = performance.now() + milliseconds;
    },
  };
}
