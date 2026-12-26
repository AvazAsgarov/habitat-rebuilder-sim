/** Keeps the last presses of a match away from the buttons of the page that follows it. */
import { Quiet } from '../logic/quiet';

export interface QuietButtons {
  /** The page comes by surprise. Its buttons listen when all keys were quiet for so long. */
  arm(milliseconds: number): void;
  /** Somebody has asked for the page. Its buttons listen almost at once. */
  ask(): void;
  /** Whether a press at this moment counts, on the clock of the browser's events. */
  isOpen(at: number): boolean;
}

/** `holdsArrows`: an arrow key from the match would walk to another button of this page. */
export function quietButtons(page: HTMLElement, holdsArrows = true): QuietButtons {
  const quiet = new Quiet(holdsArrows);
  let picture = 0;

  page.addEventListener(
    'keydown',
    (event) => {
      const { key, code, repeat, timeStamp: at } = event;
      if (quiet.press({ key, code, repeat, at })) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );
  page.addEventListener(
    'keyup',
    (event) => {
      const { key, code, repeat, timeStamp: at } = event;
      // Others still have to hear that the key is up.
      if (!quiet.release({ key, code, repeat, at })) event.preventDefault();
    },
    { capture: true },
  );
  page.addEventListener('pointerdown', (event) => quiet.use(event.timeStamp), { capture: true });
  window.addEventListener('focus', () => {
    if (page.checkVisibility()) quiet.comeBack(performance.now());
  });

  return {
    isOpen: (at) => quiet.isOpen(at),
    ask() {
      cancelAnimationFrame(picture);
      picture = 0;
      quiet.ask(performance.now());
    },
    arm(milliseconds) {
      quiet.wait(milliseconds);
      cancelAnimationFrame(picture);
      // The task after the next picture is the first moment at which somebody can see the page.
      picture = requestAnimationFrame(() => {
        const here = picture;
        setTimeout(() => here === picture && quiet.begin(performance.now()));
      });
    },
  };
}
