/** The result: who won or how many points, why, and the bill it came from. */
import { isBot, outcomeOf } from '../../../modes';
import type { MatchResult } from '../../../modes/types';
import { pathOf } from '../../../progress';
import type { Settings } from '../../../progress/types';
import { modeOf, robotOf } from '../../logic/catalogue';
import { pageKey } from '../../logic/key-names';
import { whatIsMissing } from '../../logic/missing';
import { offerOf } from '../../logic/path-words';
import { QUIET_MS } from '../../logic/quiet';
import { isLast } from '../../logic/tournament-words';
import { button } from '../../parts/button';
import { COUNT_MS } from '../../parts/count-up';
import { el, walkWithArrows, type Child } from '../../parts/dom';
import { keycaps } from '../../parts/keycaps';
import { offerLabel } from '../../parts/offer';
import { quietButtons } from '../../parts/quiet-buttons';
import { mainButton, sheet } from '../../parts/sheet';
import type { AboutResult, UiActions, UiData } from '../../types';
import { decisionResult } from './decision';
import { drillResult } from './drill';
import { duelResult } from './duel';
import { friendsResult } from './friends';
import { SCORE_ID, TITLE_ID } from './page';
import { adviceSection, shortAdvice } from './parts';
import { soloResult } from './solo';
import { STEP_ID, stepDone } from './step-done';

const BILL_ID = 'result-bill';

export interface ResultScreen {
  readonly element: HTMLElement;
  show(result: MatchResult, about: AboutResult): void;
  /** After a replay, which was opened with this button or its key. */
  focusReplay(): void;
  /**
   * The key that starts a drill again, and when it was pressed. After a run that counts it waits
   * for the number and its stars.
   */
  restartByKey(at: number): void;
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

  // Again, or on to the next step of the path when this result has finished one.
  const first = mainButton('');
  const firstWords = first.querySelector('.lid')!;
  let goOn = (): void => {};
  first.setAttribute('aria-describedby', `${TITLE_ID} ${SCORE_ID} ${STEP_ID}`);
  first.addEventListener('click', () => goOn());
  const large = (label: Child, act: () => void): HTMLElement =>
    button('button button-large', act, label);
  const home = large('Home', () => actions.quit());
  const replay = large('Replay', () => actions.openReplay());
  replay.append(keycaps([pageKey('replay')]));
  replay.classList.add('button-with-key');

  // Whoever has opened the bill once wants to see it after the next match as well.
  let wantsBill = false;
  let guardMs = QUIET_MS;
  let hasNumber = false;
  const billButton = large('All points', () => {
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
  const guard = quietButtons(element);

  return {
    element,
    show(result, about) {
      const outcome = outcomeOf(result);
      const mode = modeOf(data, result.modeId);
      const isFriends = result.opponent !== undefined && !isBot(result.opponent);
      const page = outcome
        ? (isFriends ? friendsResult : duelResult)(data, result, outcome, about)
        : mode.drill && result.drill
          ? mode.drill.situations
            ? decisionResult(data, result, result.drill, mode, about, actions)
            : drillResult(data, result, result.drill, mode, about)
          : soloResult(data, result, about);
      const { other, takesMs = COUNT_MS } = page;
      guardMs = Math.max(QUIET_MS, takesMs);
      hasNumber = result.drill?.value !== null;
      const again = result.drill
        ? el('span', { class: 'again' }, 'Again', keycaps([pageKey('back')]))
        : 'Play again';
      const playAgain = (): void => actions.restart();
      const change = (part: Partial<Settings>): void =>
        actions.changeSettings({ ...about.settings, ...part });
      const isFirst = page.isStepFirst === true;
      const done = stepDone(about, isFirst ? 0 : takesMs);
      const { now, step, tournament } = about;
      const robot = robotOf(data, result.robotId);
      const offer = done && offerOf(pathOf(now), data.modes, now.runs, robot);
      firstWords.replaceChildren(offer ? offerLabel(offer) : (page.next?.label ?? again));
      goOn = offer
        ? () => {
            const { modeId } = offer.change;
            // The tournament has a page of its own and is no choice on the title screen.
            if (!modeOf(data, modeId).isTournament) change(offer.change);
            actions.start(modeId, offer.stepId);
          }
        : (page.next?.start ?? playAgain);
      let second =
        offer || page.next
          ? large(again, playAgain)
          : other &&
            large(other.label, () => {
              change(other.change);
              playAgain();
            });
      // A match of a tournament is played once, and the way home leads past the table.
      if (tournament) {
        firstWords.replaceChildren(
          isLast(tournament.round) ? 'To the final table' : 'To the table',
        );
        goOn = () => actions.quit();
        second = undefined;
      }
      home.hidden = tournament !== null;
      const missing =
        step &&
        whatIsMissing(step, { result, saved: now.results[0]!, advice: page.advice }, data.modes);
      // Also after a step is done: the next one may be a drill, and this match has its own lesson.
      const last = missing
        ? adviceSection(missing, 'next-step not-yet')
        : page.advice &&
          (done
            ? shortAdvice(page.advice, result.drill !== undefined)
            : adviceSection(page.advice));
      main.replaceChildren(
        ...[
          ...page.title,
          ...(done && isFirst ? [done, ...page.story, last] : [...page.story, done, last]),
        ].filter((item) => item !== null),
        el(
          'div',
          { class: 'menu' },
          first,
          el('div', { class: 'menu-row' }, second, replay, page.bill && billButton, home),
        ),
      );
      billButton.textContent = page.billTitle ?? 'All points';
      bill.replaceChildren(...(page.bill ? [page.bill] : []));
      showBill();
    },
    focusReplay: () => replay.focus({ preventScroll: true }),
    restartByKey(at) {
      if (!hasNumber || guard.isOpen(at)) actions.restart();
    },
    focus() {
      // Only now, because a hidden page does not scroll. Which part does depends on the window.
      for (const part of [paper, main, bill]) part.scrollTop = 0;
      guard.arm(guardMs);
      first.focus({ preventScroll: true });
    },
  };
}
