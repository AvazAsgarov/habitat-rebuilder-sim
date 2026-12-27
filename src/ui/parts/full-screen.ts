/** The button that lets the simulator fill the whole screen, and gives the screen back. */
import { button } from './button';
import { el } from './dom';
import { icon } from './icons';

/** Chrome and Edge can leave Escape to the page, which pauses with it. Others leave full screen. */
type KeyboardWithLock = { readonly lock?: (keys: readonly string[]) => Promise<void> };

export function createFullScreenButton(): HTMLElement {
  const element = button('page-link full-screen', () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    const { keyboard } = navigator as Navigator & { readonly keyboard?: KeyboardWithLock };
    // Either may be refused, for example inside another page. Then all stays as it is.
    document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => keyboard?.lock?.(['Escape']))
      .catch(() => {});
  });
  const show = (): void => {
    const on = document.fullscreenElement !== null;
    const name = on ? 'Leave full screen' : 'Full screen';
    // A small window shows the picture alone.
    element.setAttribute('aria-label', name);
    element.title = name;
    element.replaceChildren(icon(on ? 'shrink' : 'grow'), el('span', {}, name));
  };
  element.hidden = !document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', show);
  show();
  return element;
}
