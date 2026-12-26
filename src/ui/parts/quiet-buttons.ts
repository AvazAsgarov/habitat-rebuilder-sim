/** Keeps the last presses of a match away from the buttons of the page that follows it. */
import { Quiet } from '../logic/quiet';

export interface QuietButtons {
  /** Call it when the page appears. Its buttons listen when all keys were quiet for so long. */
  arm(milliseconds: number): void;
  /** Whether a press at this moment counts, on the clock of the browser's events. */
  isOpen(at: number): boolean;
}

export function quietButtons(page: HTMLElement): QuietButtons {
  const quiet = new Quiet();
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
  // Who comes back to the window has to find the keys first, or may still press them.
  window.addEventListener('focus', () => {
    if (!quiet.isWaiting() && page.checkVisibility()) quiet.begin(performance.now());
  });

  return {
    isOpen: (at) => quiet.isOpen(at),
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
