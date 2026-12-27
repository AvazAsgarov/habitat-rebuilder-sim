/** "Be the referee": the match in the middle, the desk of the referee beside it, the tape below. */
import { judgeKey, pageKey } from '../../logic/key-names';
import { SIDE_NAMES } from '../../logic/team-words';
import { clockAt } from '../../logic/time-line';
import { el, keepTabIn, liveText, onChange } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { LOOK_AROUND } from '../../parts/keys';
import { listenToRuleLinks } from '../../parts/rule-link';
import type { Overview } from '../../../render/types';
import type { JudgedMatchInfo, JudgedResult, JudgeState, UiActions } from '../../types';
import { createCalling } from './calling';
import { createEndPicture } from './end-picture';
import { createJudgePause } from './pause';
import { createJudgedResult } from './result';
import { createJudgeRuling } from './ruling';
import { createJudgeTape } from './tape';
import { createWatching } from './watching';
import { keyButton } from './key-button';

export interface JudgeScreen {
  readonly element: HTMLElement;
  open(about: JudgedMatchInfo): void;
  draw(state: JudgeState): void;
  showResult(result: JudgedResult): void;
}

const nameOfLook = (look: Overview): string => {
  if (look === 'field') return 'Whole field';
  const side = SIDE_NAMES[look.team];
  return look.part === 'side' ? `${side}\u2019s side` : `${side}\u2019s containers`;
};

export function createJudge(actions: UiActions): JudgeScreen {
  const judge = () => actions.judge;
  let seconds = 0;
  /** The mark is in the list, also while a scene of the match is watched again. */
  let isKept = false;
  const number = el('span', {});
  const clock = el('strong', {});
  const setClock = liveText(clock);
  const heading = el(
    'header',
    { class: 'replay-top' },
    el('h1', {}, 'Be the referee', number),
    el('div', { class: 'replay-board', role: 'timer' }, el('p', {}, clock)),
  );
  const pages = {
    watch: createWatching(judge),
    call: createCalling(judge),
    ruled: createJudgeRuling(judge),
    'end-picture': createEndPicture(judge),
  };
  // From the usual place nobody can count the pieces in a hand.
  const lookAround = el('p', { class: 'judge-around' }, icon('turn'), LOOK_AROUND);
  const desk = el(
    'section',
    { class: 'judge-desk', 'aria-label': 'Your calls' },
    ...Object.values(pages).map(({ element }) => element),
    lookAround,
  );
  // Whoever has read a rule goes on with the next Space. When the rules close, the browser gives the
  // focus back to what had it before, and that must not be the link, which opens them again.
  listenToRuleLinks(desk, () => {
    const main = desk.querySelector<HTMLElement>('.judge-page:not([hidden]) .main-button');
    main?.focus({ preventScroll: true });
  });
  const tape = createJudgeTape();
  const look = el('strong', {});
  const setLook = onChange((name: string) => (look.textContent = name));
  // It is for holding, as its key is. A click alone does nothing.
  const faster = keyButton('deck-button', judgeKey('faster'), () => {}, 'Faster');
  faster.addEventListener('pointerdown', () => judge().setFaster(true));
  for (const end of ['pointerup', 'pointerleave', 'pointercancel']) {
    faster.addEventListener(end, () => judge().setFaster(false));
  }
  const setFaster = onChange((isFaster: boolean) =>
    faster.setAttribute('aria-pressed', String(isFaster)),
  );
  const deck = el(
    'footer',
    { class: 'deck' },
    tape.element,
    el(
      'div',
      { class: 'deck-row' },
      faster,
      keyButton(
        'deck-button',
        pageKey('camera'),
        () => judge().nextCamera(),
        el('span', {}, 'Camera: ', look),
      ),
      el(
        'div',
        { class: 'deck-end' },
        keyButton('deck-button', pageKey('pause'), () => judge().setPaused(true), 'Pause'),
      ),
    ),
  );
  const pause = createJudgePause(actions);
  const result = createJudgedResult(actions);
  const element = el(
    'section',
    { class: 'screen replay judge', 'aria-label': 'Be the referee' },
    heading,
    desk,
    deck,
    pause.element,
    result.element,
  );
  keepTabIn(element);

  const setStage = onChange((stage: JudgeState['stage']) => {
    const isOver = stage === 'over';
    element.dataset.stage = stage;
    for (const [name, page] of Object.entries(pages)) page.element.hidden = name !== stage;
    for (const part of [heading, desk, deck]) part.hidden = isOver;
    result.element.hidden = !isOver;
    if (isOver) result.focus();
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  // The field belongs in the middle of what the plates leave free.
  const plates = new ResizeObserver(() => {
    const { width, height } = element.getBoundingClientRect();
    if (width === 0) return;
    if (!result.element.hidden) {
      const left = result.element.getBoundingClientRect().right / width;
      return actions.coverReplay({ top: 0, bottom: 0, left, right: 0 });
    }
    const [free, low] = [desk.getBoundingClientRect(), deck.getBoundingClientRect()];
    actions.coverReplay({
      ...{ top: 0, bottom: 1 - low.top / height, left: 0, right: 1 - free.left / width },
      corners: {
        topLeft: {
          width: heading.getBoundingClientRect().right / width,
          height: heading.getBoundingClientRect().bottom / height,
        },
      },
    });
  });
  for (const plate of [element, heading, desk, deck, result.element]) plates.observe(plate);

  return {
    element,
    open(about) {
      seconds = about.seconds;
      isKept = false;
      number.textContent = `Match ${about.number} of ${about.of}`;
      tape.open(seconds);
      pages.watch.open(seconds);
    },
    draw(state) {
      const { stage, shown, isFaster, isPaused, picture, ruling, calls } = state;
      setClock(clockAt(shown, seconds));
      setLook(nameOfLook(state.look));
      setFaster(isFaster);
      faster.disabled = stage !== 'watch';
      tape.draw(state);
      pages.watch.draw(state);
      if (stage === 'call') pages.call.draw(state);
      if (stage === 'ruled') pages.ruled.draw(ruling!);
      if (stage === 'end-picture') pages['end-picture'].draw(picture!, ruling);
      // An answer needs the room, and then there is nothing left to look for.
      lookAround.hidden =
        !(stage === 'call' && !ruling) && !(stage === 'end-picture' && !picture?.answers);
      setStage(stage);
      pause.show(isPaused, !isKept && (calls.length > 0 || picture !== null));
    },
    showResult(judged) {
      isKept = true;
      result.show(judged);
    },
  };
}
