/** The result: who won or how many points, why, and the bill it came from. */
import { outcomeOf } from '../../../modes';
import type { MatchResult } from '../../../modes/types';
import { pageKey } from '../../logic/key-names';
import { el, ignoreHeldKeys, walkWithArrows } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import { mainButton, sheet } from '../../parts/sheet';
import type { AboutResult, UiActions, UiData } from '../../types';
import { drillResult } from './drill';
import { duelResult } from './duel';
import { SCORE_ID, TITLE_ID } from './page';
import { soloResult } from './solo';

/** The match can end while the player still presses a key. */
const GUARD_MS = 1000;

const BILL_ID = 'result-bill';

export interface ResultScreen {
  readonly element: HTMLElement;
  show(result: MatchResult, about: AboutResult): void;
  /** After a replay, which was opened with this button or its key. */
  focusReplay(): void;
  /** The key that starts a drill again. It waits until the player could see how the run ended. */
  restartByKey(): void;
  focus(): void;
}

export function createResult(data: UiData, actions: UiActions): ResultScreen {
  const main = el('div', { class: 'column-main' });
  const bill = el('div', {
    id: BILL_ID,
    hidden: true,
    class: 'column-side scroll',
    tabindex: 0,
    role: 'region',
    'aria-label': 'How the score came together',
  });

  const again = mainButton('Play again');
  const againWords = again.querySelector('.lid')!;
  again.setAttribute('aria-describedby', `${TITLE_ID} ${SCORE_ID}`);
  again.addEventListener('click', () => actions.restart());
  const button = (label: string, act: () => void): HTMLElement => {
    const element = el('button', { type: 'button', class: 'button button-large' }, label);
    element.addEventListener('click', act);
    return element;
  };
  const home = button('Home', () => actions.quit());
  const replay = button('Replay', () => actions.openReplay());
  replay.append(keycaps([pageKey('replay')]));
  replay.classList.add('button-with-key');

  // Whoever has opened the bill once wants to see it after the next match as well.
  let wantsBill = false;
  let guardMs = GUARD_MS;
  const billButton = button('All points', () => {
    wantsBill = !wantsBill;
    showBill();
    // In a small window it opens below the buttons.
    if (wantsBill) bill.scrollIntoView({ block: 'nearest' });
  });
  billButton.setAttribute('aria-controls', BILL_ID);
  const showBill = (): void => {
    const isOpen = wantsBill && bill.hasChildNodes();
    bill.hidden = !isOpen;
    paper.classList.toggle('sheet-wide', isOpen);
    billButton.setAttribute('aria-expanded', String(isOpen));
  };

  const paper = sheet('result', main, bill);
  const element = el('section', { class: 'screen result', 'aria-label': 'Result' }, paper);
  // The picture goes on beside the page.
  new ResizeObserver(() => {
    const { right, width } = paper.getBoundingClientRect();
    if (width > 0) actions.coverResult({ left: right / window.innerWidth, bottom: 0 });
  }).observe(paper);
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
      const { other, takesMs = 0 } = page;
      guardMs = Math.max(GUARD_MS, takesMs);
      againWords.replaceChildren(page.again ?? 'Play again');
      const more = other
        ? button(other.label, () => {
            actions.changeSettings({ ...about.settings, ...other.change });
            actions.restart();
          })
        : null;
      main.replaceChildren(
        ...page.story,
        el(
          'div',
          { class: 'menu' },
          again,
          el('div', { class: 'menu-row' }, more, replay, page.bill && billButton, home),
        ),
      );
      bill.replaceChildren(...(page.bill ? [page.bill] : []));
      showBill();
      bill.scrollTop = 0;
      main.scrollTop = 0;
    },
    focusReplay: () => replay.focus({ preventScroll: true }),
    restartByKey() {
      if (!guard.isArmed()) actions.restart();
    },
    focus() {
      guard.arm(guardMs);
      again.focus({ preventScroll: true });
    },
  };
}
