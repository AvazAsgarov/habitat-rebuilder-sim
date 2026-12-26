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
  /** The open page is the last one. `openedBy` gets the focus back when it is closed. */
  const opened: { readonly name: string; readonly openedBy: Element | null }[] = [];

  const show = (): void => {
    const current = opened.at(-1)?.name ?? null;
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
    if (last.openedBy instanceof HTMLElement) last.openedBy.focus({ preventScroll: true });
  };
  back.addEventListener('click', close);

  return {
    element,
    open,
    close,
    closeAll(): void {
      opened.length = 0;
      show();
    },
    rename(name: string, text: string) {
      titles.set(name, text);
      if (opened.at(-1)?.name === name) title.textContent = text;
    },
  };
}
