/** The button that lets the simulator fill the whole screen, and gives the screen back. */
import { el } from './dom';
import { icon } from './icons';

/** Chrome and Edge can leave Escape to the page, which pauses with it. Others leave full screen. */
type KeyboardWithLock = { readonly lock?: (keys: readonly string[]) => Promise<void> };

export function createFullScreenButton(): HTMLElement {
  const button = el('button', { type: 'button', class: 'page-link' });
  const show = (): void => {
    const on = document.fullscreenElement !== null;
    button.replaceChildren(icon(on ? 'shrink' : 'grow'), on ? 'Leave full screen' : 'Full screen');
  };
  button.hidden = !document.fullscreenEnabled;
  button.addEventListener('click', () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    const { keyboard } = navigator as Navigator & { readonly keyboard?: KeyboardWithLock };
    // Either may be refused, for example inside another page. Then all stays as it is.
    document.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => keyboard?.lock?.(['Escape']))
      .catch(() => {});
  });
  document.addEventListener('fullscreenchange', show);
  show();
  return button;
}
