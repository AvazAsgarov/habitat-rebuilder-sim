import { button, withoutFocus } from './button';
import type { Child } from './dom';

/** For the mouse only: the keyboard has a key for it, and the focus must stay off the page. */
export const pauseButton = (onPause: () => void, ...content: readonly Child[]): HTMLButtonElement =>
  withoutFocus(button({ class: 'pause-button', tabindex: -1 }, onPause, ...content));
