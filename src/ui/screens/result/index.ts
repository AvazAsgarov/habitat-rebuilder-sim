/** The result: who won or how many points, why, and the bill it came from. */
import { outcomeOf } from '../../../modes';
import type { MatchResult } from '../../../modes/types';
import type { SavedResult, Settings } from '../../../progress/types';
import { el, ignoreHeldKeys, walkWithArrows } from '../../parts/dom';
import { mainButton, sheet } from '../../parts/sheet';
import type { UiActions, UiData } from '../../types';
import { duelResult } from './duel';
import { soloResult } from './solo';

/** The match can end while the player still presses Space. */
const GUARD_MS = 1000;

export interface ResultScreen {
  readonly element: HTMLElement;
  /** `best` is the best score before this match. */
  show(result: MatchResult, best: SavedResult | null, settings: Settings): void;
  focus(): void;
}

/** What one kind of result puts on the screen. */
export interface ResultPage {
  /** From the title down to the advice. */
  readonly story: readonly HTMLElement[];
  readonly bill: readonly HTMLElement[];
  /** Another match worth playing, next to "Play again". */
  readonly other?: { readonly label: string; readonly change: Partial<Settings> };
}

export function createResult(data: UiData, actions: UiActions): ResultScreen {
  const main = el('div', { class: 'column-main' });
  const bill = el('div', {
    class: 'column-side scroll',
    tabindex: 0,
    role: 'region',
    'aria-label': 'How the score came together',
  });

  const again = mainButton('Play again');
  again.addEventListener('click', () => actions.restart());
  const button = (label: string, act: () => void): HTMLElement => {
    const element = el('button', { type: 'button', class: 'button button-large' }, label);
    element.addEventListener('click', act);
    return element;
  };
  const home = button('Home', () => actions.quit());

  const element = el(
    'section',
    { class: 'screen result', 'aria-label': 'Result' },
    sheet('wide', main, bill),
  );
  walkWithArrows(main);
  const guard = ignoreHeldKeys(element);

  return {
    element,
    show(result, best, settings) {
      const outcome = outcomeOf(result);
      const page = outcome
        ? duelResult(data, result, outcome, best)
        : soloResult(data, result, best);
      const { other } = page;
      const more = other
        ? button(other.label, () => {
            actions.changeSettings({ ...settings, ...other.change });
            actions.restart();
          })
        : null;
      main.replaceChildren(
        ...page.story,
        el('div', { class: 'menu' }, again, el('div', { class: 'menu-row' }, more, home)),
      );
      bill.replaceChildren(...page.bill);
      bill.scrollTop = 0;
      main.scrollTop = 0;
    },
    focus() {
      guard.arm(GUARD_MS);
      again.focus({ preventScroll: true });
    },
  };
}
