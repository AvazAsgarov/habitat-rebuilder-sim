/** A break while the match stands still. */
import { el, onChange, walkWithArrows } from '../../parts/dom';
import { ruleLink } from '../../parts/rule-link';
import { mainButton } from '../../parts/sheet';
import type { UiActions } from '../../types';

export function createJudgePause(actions: UiActions) {
  const button = (label: string, act: () => void, note?: HTMLElement): HTMLElement => {
    const element = el(
      'button',
      { type: 'button', class: 'button' },
      el('strong', {}, label),
      note,
    );
    element.addEventListener('click', act);
    return element;
  };
  const lost = el('small', {}, 'Your calls are lost');
  const goOn = mainButton('Continue');
  goOn.addEventListener('click', () => actions.judge.setPaused(false));
  const menu = el(
    'div',
    { class: 'menu' },
    goOn,
    button('Start again', () => actions.restart()),
    button('Leave', () => actions.quit(), lost),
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
  const open = onChange((isPaused: boolean) => {
    element.hidden = !isPaused;
    if (isPaused) goOn.focus({ preventScroll: true });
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
