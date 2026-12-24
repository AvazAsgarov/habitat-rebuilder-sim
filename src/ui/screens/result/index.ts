/** The result: who won or how many points, why, and the bill it came from. */
import { outcomeOf } from '../../../modes';
import type { MatchResult } from '../../../modes/types';
import { el, ignoreHeldKeys, walkWithArrows } from '../../parts/dom';
import { mainButton, sheet } from '../../parts/sheet';
import type { AboutResult, UiActions, UiData } from '../../types';
import { drillResult } from './drill';
import { duelResult } from './duel';
import { SCORE_ID, TITLE_ID } from './page';
import { soloResult } from './solo';

/** The match can end while the player still presses Space. */
const GUARD_MS = 1000;

export interface ResultScreen {
  readonly element: HTMLElement;
  show(result: MatchResult, about: AboutResult): void;
  focus(): void;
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
  again.setAttribute('aria-describedby', `${TITLE_ID} ${SCORE_ID}`);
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
    show(result, about) {
      const outcome = outcomeOf(result);
      const mode = data.modes.find(({ id }) => id === result.modeId);
      const page = outcome
        ? duelResult(data, result, outcome, about)
        : mode?.drill && result.drill
          ? drillResult(data, result, result.drill, mode, about)
          : soloResult(data, result, about);
      const { other } = page;
      const more = other
        ? button(other.label, () => {
            actions.changeSettings({ ...about.settings, ...other.change });
            actions.restart();
          })
        : null;
      main.replaceChildren(
        ...page.story,
        el('div', { class: 'menu' }, again, el('div', { class: 'menu-row' }, more, home)),
      );
      bill.replaceChildren(page.bill);
      bill.scrollTop = 0;
      main.scrollTop = 0;
    },
    focus() {
      guard.arm(GUARD_MS);
      again.focus({ preventScroll: true });
    },
  };
}
