/** A strip of tape across the screen, as on television: what comes behind it is from another time. */
import { el, reducedMotion } from './dom';

const WIPE_MS = 420;

export function wipe(screen: HTMLElement): void {
  if (reducedMotion()) return;
  const strip = el('i', { class: 'wipe', 'aria-hidden': 'true' });
  screen.append(strip);
  const { finished } = strip.animate(
    [{ transform: 'translateX(-115%)' }, { transform: 'translateX(115%)' }],
    { duration: WIPE_MS, easing: 'cubic-bezier(0.45, 0.1, 0.55, 0.9)' },
  );
  // It also ends when the screen is hidden meanwhile.
  finished.catch(() => {}).finally(() => strip.remove());
}
