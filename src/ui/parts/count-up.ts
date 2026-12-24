/** A total that counts up from zero when the match is over. */
import { formatPoints } from '../logic/format';
import { el, reducedMotion } from './dom';

/** The stamps in duel-result.css wait this long as well. */
const COUNT_MS = 900;

export function countUp(total: number): HTMLElement {
  const said = formatPoints(total);
  const number = el('strong', {}, said);
  if (total === 0 || reducedMotion()) return number;
  // A screen reader hears the total at once, not a number on the way.
  const rolling = el('span', { 'aria-hidden': 'true' }, '0');
  number.replaceChildren(rolling, el('span', { class: 'only-spoken' }, said));
  let start: number | null = null;
  const count = (nowMs: number): void => {
    start ??= nowMs;
    const left = 1 - Math.min(1, (nowMs - start) / COUNT_MS);
    if (left === 0) return number.replaceChildren(said);
    // Every score is a multiple of ten, so every number on the way is one too.
    rolling.textContent = formatPoints(Math.round((total * (1 - left ** 3)) / 10) * 10);
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  return number;
}
