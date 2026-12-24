/** The match clock. In the last half minute it turns yellow. */
import type { SessionStatus } from '../../modes/types';
import { formatClock } from '../logic/format';
import { isFinalStretch } from '../logic/warnings';
import { el, liveText, onChange } from './dom';

export function createClock() {
  const time = el('span', { class: 'clock-time' });
  const element = el('div', { class: 'clock', role: 'timer' }, time);
  const setTime = liveText(time);
  const setFinal = onChange((final: boolean) => element.classList.toggle('is-final', final));
  return {
    element,
    reset(seconds: number | null) {
      element.hidden = seconds === null;
      setTime(formatClock(seconds ?? 0));
      setFinal(false);
    },
    update({ remaining, phase }: SessionStatus) {
      if (remaining === null) return;
      setTime(formatClock(remaining));
      setFinal(phase !== 'countdown' && isFinalStretch(remaining));
    },
  };
}
