/** A break while the match stands still. */
import { button } from '../../parts/button';
import { el, keepTabIn, onChange, walkWithArrows } from '../../parts/dom';
import { ruleLink } from '../../parts/rule-link';
import { mainButton } from '../../parts/sheet';
import type { UiActions } from '../../types';

export function createJudgePause(actions: UiActions) {
  const lost = el('small', {}, 'Your calls are lost');
  const goOn = mainButton('Continue');
  goOn.addEventListener('click', () => actions.judge.setPaused(false));
  const menu = el(
    'div',
    { class: 'menu' },
    goOn,
    button('button', () => actions.restart(), el('strong', {}, 'Start again')),
    button('button', () => actions.quit(), el('strong', {}, 'Leave'), lost),
  );
  walkWithArrows(menu);
  const element = el(
    'div',
    { class: 'judge-pause', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Paused' },
    el(
      'div',
      { class: 'judge-break' },
      el('header', {}, el('h1', {}, 'Paused'), ruleLink('Rules')),
      menu,
    ),
  );
  element.hidden = true;
  keepTabIn(element);
  const open = onChange((isPaused: boolean) => {
    element.hidden = !isPaused;
    if (isPaused) return goOn.focus({ preventScroll: true });
    // Until the next picture a hidden button still hears the keys, and the first Space would be its.
    if (element.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  });
  return {
    element,
    /** `hasCalls`: whoever leaves now loses something. */
    show(isPaused: boolean, hasCalls: boolean): void {
      lost.hidden = !hasCalls;
      open(isPaused);
    },
  };
}
