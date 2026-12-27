/**
 * What a phone or a tablet shows instead of the game. Links are often opened there first, and
 * without keys a match would start that nobody can drive.
 */
import { isKeyboard, isTouchOnly } from '../logic/touch-only';
import { el } from '../parts/dom';

const matches = (query: string): boolean => window.matchMedia(query).matches;

/** `isTouchOnly` for the device that shows this page. */
export const hasNoKeyboard = (): boolean =>
  isTouchOnly({
    isCoarse: matches('(pointer: coarse)'),
    hasFine: matches('(any-pointer: fine)'),
    shortSide: Math.min(window.innerWidth, window.innerHeight),
  });

/** `play` starts the game after all, when somebody has connected a keyboard. */
export function showPhonePage(root: HTMLElement, play: () => void): void {
  const link = `${location.origin}${location.pathname}`;
  // It loads only when somebody wants to see it. A copy of the page without films keeps the picture.
  const film = el('video', {
    src: './films/trailer.mp4',
    poster: './share.jpg',
    'aria-label': 'Trailer',
    controls: true,
    loop: true,
    muted: true,
    playsinline: true,
    preload: 'none',
  });
  film.addEventListener('error', () => {
    film.replaceWith(el('img', { src: './share.jpg', alt: 'A robot builds a tree' }));
  });

  const words = el('span', { class: 'lid' }, 'Copy the link');
  const copy = el('button', { type: 'button', class: 'main-button' }, words);
  const address = el('p', { class: 'address' }, link.replace(/^https?:\/\//, ''));
  const status = el('p', { class: 'copied', role: 'status' });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Copied. Send it to your laptop.';
    } catch {
      window.getSelection()?.selectAllChildren(address);
      status.textContent = 'Hold the address to copy it.';
    }
  });

  const page = el(
    'main',
    { class: 'phone' },
    el('h1', {}, 'Habitat Rebuilder ', el('span', {}, 'Simulator')),
    film,
    el(
      'div',
      { class: 'phone-way' },
      el('p', {}, 'You need a laptop with a keyboard.'),
      copy,
      address,
      status,
    ),
    el('footer', {}, 'Unofficial. Not affiliated with GENIUS Olympiad.'),
  );
  root.append(page);

  const listen = ({ code }: KeyboardEvent): void => {
    if (!isKeyboard(code)) return;
    window.removeEventListener('keydown', listen);
    page.remove();
    play();
  };
  window.addEventListener('keydown', listen);
}
