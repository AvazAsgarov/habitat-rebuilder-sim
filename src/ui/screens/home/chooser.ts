/** What to do: play, train or think. Each has a few entries: modes to choose, and pages to open. */
import type { ModeDefinition, ModeGroup } from '../../../modes/types';
import { walk } from '../../logic/walk';
import { button } from '../../parts/button';
import { el } from '../../parts/dom';
import { icon } from '../../parts/icons';
import type { HomeState } from './state';

/**
 * Four entries fit into a group. With more of them the menu gets too high for a small notebook. One of
 * them has to be a mode, because Start is always there.
 */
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
function walkBy(event: KeyboardEvent, list: HTMLElement): void {
  const step = STEPS[event.key];
  if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  const entries = [...list.querySelectorAll<HTMLElement>('input, button')];
  const at = entries.indexOf(event.target as HTMLElement);
  const next = entries[walk(at, step, entries.length)]!;
  next.focus();
  if (next instanceof HTMLInputElement) next.click();
}

export function createChooser(
  modes: readonly ModeDefinition[],
  pages: readonly PageEntry[],
  choose: (modeId: string) => void,
) {
  let chosen: ModeDefinition | null = null;
  /** Whoever comes back to a group finds the mode that was chosen there. */
  const lastIn = new Map<ModeGroup, ModeDefinition>();
  const turnTo = (group: ModeGroup): void => {
    for (const { id, tab, entries } of groups) {
      tab.checked = id === group;
      entries.hidden = id !== group;
    }
  };

  const groups = GROUPS.flatMap(({ id, title }) => {
    const own = modes.filter(({ group }) => group === id);
    const ownPages = pages.filter(({ group }) => group === id);
    if (own.length === 0) return [];

    const tab = el('input', { type: 'radio', name: 'home-group', value: id });
    tab.addEventListener('change', () => {
      turnTo(id);
      choose((lastIn.get(id) ?? own[0]!).id);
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
      const door = button(
        { class: 'mode mode-page', title: page.summary },
        () => page.open(),
        page.title,
        note,
        icon('right'),
      );
      return { page, note, door };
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
      ...links.map(({ door }) => door),
    );
    entries.addEventListener('keydown', (event) => walkBy(event, entries));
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
  };
}
