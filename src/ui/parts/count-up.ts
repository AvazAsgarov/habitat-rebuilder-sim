/** A total that counts up from zero when the match is over. */
import { formatPoints } from '../logic/format';
import { el, reducedMotion } from './dom';

/** The stamps in duel-result.css and drill-result.css wait this long as well. */
export const COUNT_MS = 900;

/** Every score is a multiple of ten, so every number on the way is one too. */
const points = (number: number): string => formatPoints(Math.round(number / 10) * 10);

export function countUp(total: number, say: (number: number) => string = points): HTMLElement {
  const said = say(total);
  const number = el('strong', {}, said);
  if (total === 0 || reducedMotion()) return number;
  // A screen reader hears the total at once, not a number on the way.
  const rolling = el('span', { 'aria-hidden': 'true' }, say(0));
  number.replaceChildren(rolling, el('span', { class: 'only-spoken' }, said));
  let start: number | null = null;
  const count = (nowMs: number): void => {
    start ??= nowMs;
    const left = 1 - Math.min(1, (nowMs - start) / COUNT_MS);
    if (left === 0) return number.replaceChildren(said);
    rolling.textContent = say(total * (1 - left ** 3));
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  return number;
}
