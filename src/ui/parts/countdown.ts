/** The big numbers before the start. "Go" follows them; without a countdown nothing appears. */
import type { SessionStatus } from '../../modes/types';
import type { Team } from '../../spec/field';
import { el, onChange, reducedMotion } from './dom';

const GO_MS = 700;

export function createCountdown() {
  const count = el('strong', {});
  const side = el('span', { class: 'countdown-side' });
  const element = el(
    'div',
    { class: 'countdown', hidden: true },
    el('span', {}, 'Get ready'),
    count,
    side,
  );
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
    /** `sideText` tells the player which team is theirs. */
    start(sideText: string | null, team: Team = 'blue') {
      side.hidden = sideText === null;
      side.textContent = sideText;
      side.dataset.owner = team;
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
