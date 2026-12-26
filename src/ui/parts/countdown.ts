/**
 * The numbers before the start, in the place of the clock: the field stays free, so that everybody
 * can plan the first way. "Go" follows them; without a countdown nothing appears.
 */
import type { SessionStatus } from '../../modes/types';
import { el, onChange, reducedMotion } from './dom';

const GO_MS = 700;

export function createCountdown() {
  const title = el('span', {});
  const count = el('strong', {});
  const element = el('div', { class: 'countdown', hidden: true }, title, count);
  let timer = 0;
  const show = onChange((text: string) => {
    clearTimeout(timer);
    count.textContent = text;
    element.hidden = text === '';
    element.classList.toggle('is-go', text === 'Go');
    if (text === 'Go') timer = window.setTimeout(() => (element.hidden = true), GO_MS);
    if (text === '' || reducedMotion()) return;
    count.animate(
      [
        { transform: 'scale(1.25)', opacity: 0.4 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  });
  return {
    element,
    start(text = 'Get ready') {
      title.textContent = text;
      show('');
      element.hidden = true;
    },
    update({ phase, countdown }: SessionStatus) {
      if (phase === 'countdown') show(String(Math.max(1, Math.ceil(countdown))));
      else show(phase === 'running' && count.textContent !== '' ? 'Go' : '');
    },
    stop: () => clearTimeout(timer),
  };
}
