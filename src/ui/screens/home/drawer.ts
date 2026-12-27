/** Everything that is not needed to start: one page at a time, on a sheet over the title screen. */
import { button } from '../../parts/button';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { sheet } from '../../parts/sheet';
import type { HomeState } from './state';

export interface DrawerPage {
  readonly name: string;
  readonly title: string;
  readonly content: HTMLElement;
  /** Shows in `content` what is true now. */
  readonly draw: (state: HomeState) => void;
}

export function createDrawer(
  pages: readonly DrawerPage[],
  onChange: (open: string | null) => void,
) {
  const title = el('h1', { tabindex: -1 });
  const titles = new Map(pages.map((page) => [page.name, page.title]));
  const back = button({ class: 'back', 'aria-label': 'Back' }, () => close(), icon('arrowLeft'));
  const holders = pages.map(({ content }) => el('div', { class: 'page', hidden: true }, content));
  const element = sheet('drawer', el('header', {}, back, title), ...holders);
  /** The open page is the last one. `openedBy` gets the focus back when it is closed. */
  const opened: { readonly name: string; readonly openedBy: Element | null }[] = [];

  /**
   * Pages that show what is true now. The others wait until somebody opens them: to draw all of them
   * after each click would make the click slow.
   */
  const fresh = new Set<DrawerPage>();
  let state: HomeState | null = null;
  const drawOpen = (): void => {
    const page = pages.find(({ name }) => name === opened.at(-1)?.name);
    if (!state || !page || fresh.has(page)) return;
    fresh.add(page);
    page.draw(state);
  };

  const show = (): void => {
    const current = opened.at(-1)?.name ?? null;
    drawOpen();
    pages.forEach((page, index) => (holders[index]!.hidden = page.name !== current));
    if (current !== null) title.textContent = titles.get(current)!;
    onChange(current);
  };
  const open = (name: string): void => {
    opened.push({ name, openedBy: document.activeElement });
    show();
    pages.find((page) => page.name === name)!.content.scrollTop = 0;
    title.focus({ preventScroll: true });
  };
  /** One page back, or to the title screen. */
  const close = (): void => {
    const last = opened.pop();
    if (!last) return;
    show();
    // What opened the page may be gone, or the page for two has taken the focus from it. Without the
    // title a hidden button would keep the focus and get the next key.
    title.focus({ preventScroll: true });
    if (last.openedBy instanceof HTMLElement) last.openedBy.focus({ preventScroll: true });
  };

  return {
    element,
    open,
    close,
    closeAll(): void {
      opened.length = 0;
      show();
    },
    /** Something has changed. */
    show(next: HomeState): void {
      state = next;
      fresh.clear();
      drawOpen();
    },
    rename(name: string, text: string) {
      titles.set(name, text);
      if (opened.at(-1)?.name === name) title.textContent = text;
    },
  };
}
