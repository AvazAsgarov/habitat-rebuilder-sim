/** Pages of one sheet behind a row of tabs. Left and right switch the page. */
import { el } from './dom';

export interface Tabs {
  readonly element: HTMLElement;
  open(index: number): void;
  /** Offers a page or takes it away. An open page that goes away gives way to the first one. */
  offer(index: number, offered: boolean): void;
}

export function tabs(
  name: string,
  pages: readonly { readonly title: string; readonly content: HTMLElement }[],
  onOpen: (index: number) => void = () => {},
): Tabs {
  const buttons = pages.map(({ title }, index) =>
    el(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'tab',
        id: `${name}-tab-${index}`,
        'aria-controls': `${name}-page-${index}`,
      },
      title,
    ),
  );
  const panels = pages.map(({ content }, index) =>
    el(
      'div',
      {
        role: 'tabpanel',
        class: 'page',
        id: `${name}-page-${index}`,
        'aria-labelledby': `${name}-tab-${index}`,
      },
      content,
    ),
  );
  const open = (index: number): void => {
    buttons.forEach((button, at) => {
      button.setAttribute('aria-selected', String(at === index));
      button.tabIndex = at === index ? 0 : -1;
    });
    panels.forEach((panel, at) => (panel.hidden = at !== index));
    onOpen(index);
  };
  const list = el('div', { role: 'tablist', class: 'tabs' }, ...buttons);
  // The open page stays as it is.
  const choose = (index: number): void => void (panels[index]!.hidden && open(index));
  buttons.forEach((button, index) => button.addEventListener('click', () => choose(index)));
  list.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const offered = buttons.filter((button) => !button.hidden);
    const at = offered.indexOf(document.activeElement as HTMLButtonElement);
    const next = offered[(at + step + offered.length) % offered.length]!;
    next.focus();
    // A page may take the focus for itself.
    choose(buttons.indexOf(next));
  });
  open(0);
  return {
    element: el('div', { class: 'pages' }, list, ...panels),
    open,
    offer(index, offered) {
      buttons[index]!.hidden = !offered;
      if (!offered && !panels[index]!.hidden) open(0);
    },
  };
}
