/** What to do: play, train or think. Each has a few entries: modes to choose, and pages to open. */
import type { ModeDefinition, ModeGroup } from '../../../modes/types';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { HomeState } from './state';

/** Four entries fit into a group. With more of them the menu gets too high for a small notebook. */
const GROUPS: readonly { readonly id: ModeGroup; readonly title: string }[] = [
  { id: 'play', title: 'Play' },
  { id: 'train', title: 'Train' },
  { id: 'think', title: 'Think' },
];

/** An entry that opens a page of its own instead of a match. */
export interface PageEntry {
  readonly group: ModeGroup;
  readonly title: string;
  readonly summary: string;
  /** A few small words beside the title, such as "3 of 5". */
  readonly note?: (state: HomeState) => string;
  open(): void;
}

const STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/** The arrows go through all entries in turn. By itself a browser would leave out the pages. */
function walk(event: KeyboardEvent, list: HTMLElement): void {
  const step = STEPS[event.key];
  if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  const entries = [...list.querySelectorAll<HTMLElement>('input, button')];
  const at = entries.indexOf(event.target as HTMLElement);
  const next = entries[(at + step + entries.length) % entries.length]!;
  next.focus();
  if (next instanceof HTMLInputElement) next.click();
}

/** `onTurn` hears of every other group, also of one in which nothing can be chosen. */
export function createChooser(
  modes: readonly ModeDefinition[],
  pages: readonly PageEntry[],
  choose: (modeId: string) => void,
  onTurn: () => void,
) {
  let open: ModeGroup = 'play';
  let chosen: ModeDefinition | null = null;
  /** Whoever comes back to a group finds the mode that was chosen there. */
  const lastIn = new Map<ModeGroup, ModeDefinition>();
  const turnTo = (group: ModeGroup): void => {
    open = group;
    for (const { id, tab, entries } of groups) {
      tab.checked = id === open;
      entries.hidden = id !== open;
    }
    onTurn();
  };

  const groups = GROUPS.flatMap(({ id, title }) => {
    const own = modes.filter(({ group }) => group === id);
    const ownPages = pages.filter(({ group }) => group === id);
    if (own.length + ownPages.length === 0) return [];

    const tab = el('input', { type: 'radio', name: 'home-group', value: id });
    tab.addEventListener('change', () => {
      turnTo(id);
      const mode = lastIn.get(id) ?? own[0];
      if (mode) choose(mode.id);
    });
    const inputs = own.map((mode) => {
      const input = el('input', {
        type: 'radio',
        name: 'home-mode',
        value: mode.id,
        'aria-description': mode.summary,
      });
      input.addEventListener('change', () => choose(mode.id));
      return { mode, input };
    });
    const links = ownPages.map((page) => {
      const note = el('small');
      const button = el(
        'button',
        { type: 'button', class: 'mode mode-page', title: page.summary },
        page.title,
        note,
        icon('right'),
      );
      button.addEventListener('click', page.open);
      return { page, note, button };
    });
    const entries = el(
      'fieldset',
      { class: 'modes' },
      el('legend', { class: 'only-spoken' }, 'Mode'),
      ...inputs.map(({ mode, input }) =>
        el(
          'label',
          { class: 'taped mode', title: mode.summary },
          input,
          el('span', {}, mode.title),
        ),
      ),
      ...links.map(({ button }) => button),
    );
    entries.addEventListener('keydown', (event) => walk(event, entries));
    tab.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || own.length > 0) return;
      event.preventDefault();
      links[0]!.button.focus();
    });
    const label = el('label', { class: 'group' }, tab, el('span', {}, title));
    return { id, tab, label, inputs, links, entries };
  });

  return {
    element: el(
      'div',
      {},
      el(
        'fieldset',
        { class: 'groups' },
        el('legend', { class: 'only-spoken' }, 'What to do'),
        ...groups.map(({ label }) => label),
      ),
      ...groups.map(({ entries }) => entries),
    ),
    show(state: HomeState): void {
      const { mode } = state;
      const isNew = mode !== chosen;
      chosen = mode;
      lastIn.set(mode.group!, mode);
      if (isNew) turnTo(mode.group!);
      for (const { inputs, links } of groups) {
        for (const entry of inputs) entry.input.checked = entry.mode === mode;
        for (const { page, note } of links) note.textContent = page.note?.(state) ?? '';
      }
    },
    turnToChosen: (): void => turnTo(chosen!.group!),
    /** The chosen mode belongs to the open group, so it can start. */
    isReady: (): boolean => chosen?.group === open,
  };
}
