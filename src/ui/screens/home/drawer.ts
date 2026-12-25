/** Everything that is not needed to start: one page at a time, on a sheet over the title screen. */
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import { sheet } from '../../parts/sheet';

export interface DrawerPage {
  readonly name: string;
  readonly title: string;
  readonly content: HTMLElement;
}

export function createDrawer(
  pages: readonly DrawerPage[],
  onChange: (open: string | null) => void,
) {
  const title = el('h1', { tabindex: -1 });
  const titles = new Map(pages.map((page) => [page.name, page.title]));
  const back = el(
    'button',
    { type: 'button', class: 'back', 'aria-label': 'Back' },
    icon('arrowLeft'),
  );
  const holders = pages.map(({ content }) => el('div', { class: 'page', hidden: true }, content));
  const element = sheet('drawer', el('header', {}, back, title), ...holders);
  let current: string | null = null;
  /** Gets the focus back when the page is closed. */
  let openedBy: Element | null = null;

  const open = (name: string): void => {
    openedBy = document.activeElement;
    current = name;
    pages.forEach((page, index) => (holders[index]!.hidden = page.name !== name));
    title.textContent = titles.get(name)!;
    onChange(current);
    title.focus({ preventScroll: true });
  };
  const close = (): void => {
    if (current === null) return;
    current = null;
    onChange(null);
    if (openedBy instanceof HTMLElement) openedBy.focus({ preventScroll: true });
  };
  back.addEventListener('click', close);

  return {
    element,
    open,
    close,
    rename(name: string, text: string) {
      titles.set(name, text);
      if (current === name) title.textContent = text;
    },
  };
}
