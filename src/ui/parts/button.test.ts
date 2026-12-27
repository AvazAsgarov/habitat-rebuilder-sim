import { beforeAll, expect, test, vi } from 'vitest';
import type * as Buttons from './button';

/** As much of an element as a button needs. */
class Part extends EventTarget {
  readonly attributes: Record<string, string> = {};
  readonly content: unknown[] = [];
  constructor(readonly tag: string) {
    super();
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  append(...children: unknown[]): void {
    this.content.push(...children);
  }
}
const part = (element: HTMLElement): Part => element as unknown as Part;

let button: typeof Buttons.button;
let pageLink: typeof Buttons.pageLink;
let withoutFocus: typeof Buttons.withoutFocus;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', {
    createElement: (tag: string) =>
      tag === 'template' ? { content: { firstElementChild: 'a drawing' } } : new Part(tag),
  });
  ({ button, pageLink, withoutFocus } = await import('./button'));
});

test('a button has its look and its content, and sends no form', () => {
  const one = part(button('button button-row', () => {}, 'Replay', null, 'V'));
  expect(one.tag).toBe('button');
  expect(one.attributes).toEqual({ type: 'button', class: 'button button-row' });
  expect(one.content).toEqual(['Replay', 'V']);
});

test('a button with a picture has a name instead of a look', () => {
  const one = part(button({ 'aria-label': 'Next robot' }, () => {}));
  expect(one.attributes).toEqual({ type: 'button', 'aria-label': 'Next robot' });
});

test('a press does it once, and hands nothing over', () => {
  const act = vi.fn();
  button('button', act).dispatchEvent(new Event('click'));
  expect(act.mock.calls).toEqual([[]]);
});

test('a link to a page has an arrow behind its name', () => {
  const act = vi.fn();
  const one = pageLink('Settings', act);
  expect(part(one).attributes.class).toBe('page-link');
  expect(part(one).content).toEqual(['Settings', 'a drawing']);
  one.dispatchEvent(new Event('click'));
  expect(act).toHaveBeenCalledOnce();
});

test('the mouse presses a button without giving it the focus', () => {
  const act = vi.fn();
  const press = (element: HTMLElement): Event => {
    const event = new Event('mousedown', { cancelable: true });
    element.dispatchEvent(event);
    element.dispatchEvent(new Event('click'));
    return event;
  };
  expect(press(button('button', act)).defaultPrevented).toBe(false);
  expect(press(withoutFocus(button('button', act))).defaultPrevented).toBe(true);
  expect(act).toHaveBeenCalledTimes(2);
});
